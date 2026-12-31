import { EventEmitter } from "events";
import { getAdapter } from "../driver.js";
import { parseJson, stringifyJson } from "../helpers/jsonCol.js";
import { getMeta, setMeta } from "../helpers/metaStore.js";
import { getCachedTokens, getCacheCreationTokens, getInputTokens } from "../../../shared/utils/requestTokens.js";
import { providerLabel } from "../../../shared/utils/providerLabel.js";
import { normalizeUsageStatus, statusBucketClause, toIsoOrNull } from "../helpers/statusBuckets.js";
import { createRouteNamer } from "../helpers/routeNames.js";
import { addActivity, createActivity } from "../helpers/requestActivity.js";
import { CHARGED_USD_SQL, chargedUsd } from "../../../shared/utils/usageCharge.js";
import { CHAT_COMPLETIONS_PATH, imageModelId } from "../../../shared/constants/imageModels.js";

export { USAGE_STATUS_BUCKETS } from "../helpers/statusBuckets.js";

function maskApiKey(key) {
  if (!key || typeof key !== "string") return null;
  const trimmed = key.trim();
  if (trimmed.length <= 12) return trimmed.charAt(0) + "***";
  // Keep the tail: keys sharing a machine-id prefix (team keys) must not collide.
  return trimmed.slice(0, 8) + "***" + trimmed.slice(-4);
}

async function debitOwnerForApiKeyUsage(apiKey, costUsd, meta = null) {
  if (!apiKey || !(Number(costUsd) > 0)) return;
  const { resolveApiKey } = await import("./apiKeysRepo.js");
  const { debitUserCreditForUsage } = await import("./usersRepo.js");
  const resolved = await resolveApiKey(apiKey);
  const ownerId = resolved?.owner?.id || resolved?.ownerUserId;
  if (!ownerId) return;
  // Admin keys still debit when balance > 0 so self-usage is visible; zero stays allowed.
  await debitUserCreditForUsage(ownerId, costUsd, meta);
}


/**
 * Cache token counts are stored inside the JSON `tokens` blob, not as columns,
 * and the key depends on the upstream family: OpenAI-style `cached_tokens` vs
 * Claude-style `cache_read_input_tokens`. These mirror getCachedTokens() /
 * getCacheCreationTokens() from shared/utils/requestTokens.js so a SQL SUM and
 * a JS read of the same row can never disagree.
 *
 * `json_valid` guards rows written before the column was JSON (and any truncated
 * blob): json_extract on invalid JSON raises, which would fail the whole query.
 */
export const CACHED_TOKENS_SQL = (column) => `CASE WHEN json_valid(${column}) THEN COALESCE(
  CAST(json_extract(${column}, '$.cached_tokens') AS INTEGER),
  CAST(json_extract(${column}, '$.cache_read_input_tokens') AS INTEGER),
  0) ELSE 0 END`;

export const CACHE_WRITE_TOKENS_SQL = (column) => `CASE WHEN json_valid(${column}) THEN COALESCE(
  CAST(json_extract(${column}, '$.cache_creation_input_tokens') AS INTEGER),
  CAST(json_extract(${column}, '$.prompt_tokens_details.cache_creation_tokens') AS INTEGER),
  0) ELSE 0 END`;

const PENDING_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const ERROR_HIGHLIGHT_MS = 10 * 1000;
const RING_CAP = 50;
const RECENT_REQUEST_LIMIT = 20;
function isImageRequest({ endpoint, model }) {
  return /^\/(?:api\/)?v1\/(?:v1\/)?images\/(?:generations|edits)\/?$/.test(endpoint)
    || (CHAT_COMPLETIONS_PATH.test(endpoint) && Boolean(imageModelId(model)));
}

const CONN_CACHE_TTL_MS = 30 * 1000;
const PERIOD_MS = {
  "5m": 300000,
  "15m": 900000,
  "1h": 3600000,
  "6h": 21600000,
  "12h": 43200000,
  "24h": 86400000,
  "3d": 259200000,
  "7d": 604800000,
  "14d": 1209600000,
  "30d": 2592000000,
  "60d": 5184000000,
};

/** Chart bucket sizing per period: how many buckets, and the width of each. */
export const CHART_BUCKET_CONFIG = {
  "5m": { bucketMs: 15000, bucketCount: 20 },
  "15m": { bucketMs: 30000, bucketCount: 30 },
  "1h": { bucketMs: 120000, bucketCount: 30 },
  "6h": { bucketMs: 900000, bucketCount: 24 },
  "12h": { bucketMs: 1800000, bucketCount: 24 },
  "24h": { bucketMs: 3600000, bucketCount: 24 },
  "3d": { bucketMs: 3600000, bucketCount: 72 },
  "7d": { bucketMs: 86400000, bucketCount: 7 },
  "14d": { bucketMs: 86400000, bucketCount: 14 },
  "30d": { bucketMs: 86400000, bucketCount: 30 },
  "60d": { bucketMs: 86400000, bucketCount: 60 },
};

// In-memory state shared across Next.js modules
if (!global._pendingRequests) global._pendingRequests = { byModel: {}, byAccount: {} };
if (!global._pendingRequestsByApiKey) global._pendingRequestsByApiKey = {};
if (!global._lastErrorProvider) global._lastErrorProvider = { provider: "", ts: 0 };
if (!global._statsEmitter) {
  global._statsEmitter = new EventEmitter();
  global._statsEmitter.setMaxListeners(50);
}
if (!global._pendingGroups) global._pendingGroups = new Map();
if (!global._recentRing) global._recentRing = { items: [], initialized: false };
if (!global._connectionMapCache) global._connectionMapCache = { map: {}, ts: 0 };
if (!global._statsEmitTimers) global._statsEmitTimers = { pending: null, update: null };

const pendingRequests = global._pendingRequests;
const pendingRequestsByApiKey = global._pendingRequestsByApiKey;
const lastErrorProvider = global._lastErrorProvider;
const pendingGroups = global._pendingGroups;
const recentRing = global._recentRing;
const connCache = global._connectionMapCache;
const statsEmitTimers = global._statsEmitTimers;

export const statsEmitter = global._statsEmitter;

function scheduleStatsEvent(event, delayMs = 150) {
  const key = event === "update" ? "update" : "pending";
  if (statsEmitTimers[key]) return;
  statsEmitTimers[key] = setTimeout(() => {
    statsEmitTimers[key] = null;
    statsEmitter.emit(event);
  }, delayMs);
  statsEmitTimers[key]?.unref?.();
}

function getLocalDateKey(timestamp) {
  const d = timestamp ? new Date(timestamp) : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addToCounter(target, key, values) {
  if (!target[key]) target[key] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0 };
  target[key].requests += values.requests || 1;
  target[key].promptTokens += values.promptTokens || 0;
  target[key].completionTokens += values.completionTokens || 0;
  target[key].cachedTokens += values.cachedTokens || 0;
  target[key].cost += values.cost || 0;
  if (values.meta) Object.assign(target[key], values.meta);
}

function aggregateEntryToDay(day, entry) {
  const promptTokens = entry.tokens?.prompt_tokens || entry.tokens?.input_tokens || 0;
  const completionTokens = entry.tokens?.completion_tokens || entry.tokens?.output_tokens || 0;
  const cachedTokens = entry.tokens?.cached_tokens || entry.tokens?.cache_read_input_tokens || 0;
  const cost = entry.cost || 0;
  const vals = { promptTokens, completionTokens, cachedTokens, cost };

  day.requests = (day.requests || 0) + 1;
  day.promptTokens = (day.promptTokens || 0) + promptTokens;
  day.completionTokens = (day.completionTokens || 0) + completionTokens;
  day.cachedTokens = (day.cachedTokens || 0) + cachedTokens;
  day.cost = (day.cost || 0) + cost;

  day.byProvider ||= {};
  day.byModel ||= {};
  day.byAccount ||= {};
  day.byApiKey ||= {};
  day.byEndpoint ||= {};

  if (entry.provider) addToCounter(day.byProvider, entry.provider, vals);

  const modelKey = entry.provider ? `${entry.model}|${entry.provider}` : entry.model;
  addToCounter(day.byModel, modelKey, { ...vals, meta: { rawModel: entry.model, provider: entry.provider } });

  if (entry.connectionId) {
    addToCounter(day.byAccount, entry.connectionId, { ...vals, meta: { rawModel: entry.model, provider: entry.provider } });
  }

  const apiKeyVal = entry.apiKey && typeof entry.apiKey === "string" ? entry.apiKey : "local-no-key";
  const akModelKey = `${apiKeyVal}|${entry.model}|${entry.provider || "unknown"}`;
  addToCounter(day.byApiKey, akModelKey, { ...vals, meta: { rawModel: entry.model, provider: entry.provider, apiKey: entry.apiKey || null } });

  const endpoint = entry.endpoint || "Unknown";
  const epKey = `${endpoint}|${entry.model}|${entry.provider || "unknown"}`;
  addToCounter(day.byEndpoint, epKey, { ...vals, meta: { endpoint, rawModel: entry.model, provider: entry.provider } });
}

function pushToRing(entry) {
  recentRing.items.push(entry);
  if (recentRing.items.length > RING_CAP) {
    recentRing.items = recentRing.items.slice(-RING_CAP);
  }
}

async function getConnectionMapCached() {
  if (Date.now() - connCache.ts < CONN_CACHE_TTL_MS) return connCache.map;
  try {
    const { getProviderConnections } = await import("./connectionsRepo.js");
    const all = await getProviderConnections();
    const map = {};
    for (const c of all) map[c.id] = c.name || c.email || c.id;
    connCache.map = map;
    connCache.ts = Date.now();
  } catch {}
  return connCache.map;
}

async function ensureRingInitialized() {
  if (recentRing.initialized) return;
  recentRing.initialized = true;
  try {
    const db = await getAdapter();
    const rows = db.all(`SELECT timestamp, provider, model, connectionId, apiKey, endpoint, cost, status, tokens FROM usageHistory ORDER BY id DESC LIMIT ?`, [RING_CAP]);
    recentRing.items = rows.reverse().map((r) => ({
      timestamp: r.timestamp, provider: r.provider, model: r.model, connectionId: r.connectionId,
      apiKey: r.apiKey, endpoint: r.endpoint, cost: r.cost, status: r.status,
      tokens: parseJson(r.tokens, {}),
    }));
  } catch {}
}

export async function calculateRequestCost(provider, model, tokens, publicModel = null) {
  if (!tokens || !provider || !model) return 0;
  try {
    const { getPricingForModel } = await import("./pricingRepo.js");
    const pricing = await getPricingForModel(provider, model, publicModel);
    if (!pricing) return 0;

    // Delegate the actual math to the single source of truth (avoids the two
    // copies drifting apart — see open-sse/providers/pricing.js for the
    // cache-inclusive prompt_tokens convention this assumes).
    const { calculateCostFromTokens } = await import("open-sse/providers/pricing.js");
    return calculateCostFromTokens(tokens, pricing);
  } catch (e) {
    console.error("Error calculating cost:", e);
    return 0;
  }
}

/**
 * Input-side vs output-side cost split for display (e.g. request detail drawer).
 * Mirrors open-sse/providers/pricing.js's calculateCostFromTokens formula, split
 * into two buckets instead of one scalar. Returns null when pricing is unavailable.
 */
export async function calculateRequestCostBreakdown(provider, model, tokens, publicModel = null) {
  if (!tokens || !provider || !model) return null;
  try {
    const { getPricingForModel } = await import("./pricingRepo.js");
    const pricing = await getPricingForModel(provider, model, publicModel);
    if (!pricing) return null;

    const inputTokens = tokens.prompt_tokens || tokens.input_tokens || 0;
    const cachedTokens = tokens.cached_tokens || tokens.cache_read_input_tokens || 0;
    const cacheCreationTokens = tokens.cache_creation_input_tokens || 0;
    const nonCachedInput = Math.max(0, inputTokens - cachedTokens - cacheCreationTokens);
    const outputTokens = tokens.completion_tokens || tokens.output_tokens || 0;
    const reasoningTokens = tokens.reasoning_tokens || 0;

    let input = nonCachedInput * (pricing.input / 1000000);
    if (cachedTokens > 0) input += cachedTokens * ((pricing.cached || pricing.input) / 1000000);
    if (cacheCreationTokens > 0) input += cacheCreationTokens * ((pricing.cache_creation || pricing.input) / 1000000);

    let output = outputTokens * (pricing.output / 1000000);
    if (reasoningTokens > 0) output += reasoningTokens * ((pricing.reasoning || pricing.output) / 1000000);

    return { input, output, total: input + output };
  } catch (e) {
    console.error("Error calculating cost breakdown:", e);
    return null;
  }
}

function adjustPending(counts, key, delta) {
  const count = (counts[key] || 0) + delta;
  if (count > 0) counts[key] = count;
  else delete counts[key];
}

export function getActiveProviders() {
  const providers = new Set();
  for (const group of pendingGroups.values()) {
    if (group.provider) providers.add(group.provider);
  }
  return [...providers];
}

export function trackPendingRequest(model, provider, connectionId, started, error = false, apiKey = null) {
  const apiKeyBucket = apiKey || "__local__";
  const key = JSON.stringify([connectionId, model, provider, apiKeyBucket]);
  let group = pendingGroups.get(key);
  if (!started) {
    // Legacy callers pair start/stop by account and model, not by handle.
    const finish = group?.requests.values().next().value;
    finish?.(error);
    return;
  }

  if (!group) {
    group = { provider, requests: new Set() };
    pendingGroups.set(key, group);
  }
  const modelKey = provider ? `${model} (${provider})` : model;
  const updateCounts = (delta) => {
    adjustPending(pendingRequests.byModel, modelKey, delta);
    if (connectionId) {
      const counts = pendingRequests.byAccount[connectionId] ??= {};
      adjustPending(counts, modelKey, delta);
      if (!Object.keys(counts).length) delete pendingRequests.byAccount[connectionId];
    }
    const byKey = pendingRequestsByApiKey[apiKeyBucket] ??= {};
    adjustPending(byKey, modelKey, delta);
    if (!Object.keys(byKey).length) delete pendingRequestsByApiKey[apiKeyBucket];
    scheduleStatsEvent("pending");
  };

  const finish = (failed = false) => {
    if (!group.requests.delete(finish)) return;
    clearTimeout(timer);
    if (failed && provider) {
      lastErrorProvider.provider = provider.toLowerCase();
      lastErrorProvider.ts = Date.now();
      clearTimeout(lastErrorProvider.timer);
      lastErrorProvider.timer = setTimeout(() => scheduleStatsEvent("pending"), ERROR_HIGHLIGHT_MS);
      lastErrorProvider.timer.unref?.();
    }
    updateCounts(-1);
    if (!group.requests.size) {
      pendingGroups.delete(key);
      statsEmitter.emit("activity");
    }
  };
  const timer = setTimeout(finish, PENDING_IDLE_TIMEOUT_MS);
  timer.unref?.();
  group.requests.add(finish);
  updateCounts(1);
  if (group.requests.size === 1) statsEmitter.emit("activity");
  return {
    finish,
    touch() {
      if (group.requests.has(finish)) timer.refresh?.();
    },
  };
}

export async function getActiveRequests() {
  const activeRequests = [];
  const connectionMap = await getConnectionMapCached();

  for (const [connectionId, models] of Object.entries(pendingRequests.byAccount)) {
    for (const [modelKey, count] of Object.entries(models)) {
      if (count > 0) {
        const accountName = connectionMap[connectionId] || `Account ${connectionId.slice(0, 8)}...`;
        const match = modelKey.match(/^(.*) \((.*)\)$/);
        activeRequests.push({
          model: match ? match[1] : modelKey,
          provider: match ? match[2] : "unknown",
          account: accountName, count,
        });
      }
    }
  }

  await ensureRingInitialized();
  const recentRequests = buildRecentRequests(
    [...recentRing.items].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
  );

  const errorProvider = (Date.now() - lastErrorProvider.ts < ERROR_HIGHLIGHT_MS) ? lastErrorProvider.provider : "";
  return { activeRequests, recentRequests, errorProvider };
}

/** `every` keeps failed and repeated calls, for a list that has to match the account's log. */
function buildRecentRequests(rows, { every = false } = {}) {
  const seen = new Set();
  const recent = [];
  for (const row of rows) {
    const { timestamp, model } = row;
    const provider = row.provider || "";
    const tokens = parseJson(row.tokens, {}) || {};
    const promptTokens = tokens.prompt_tokens || tokens.input_tokens || 0;
    const completionTokens = tokens.completion_tokens || tokens.output_tokens || 0;

    // Distinct image requests often have identical or missing token counts.
    if (!every && !isImageRequest(row)) {
      if (promptTokens === 0 && completionTokens === 0) continue;
      const minute = timestamp ? timestamp.slice(0, 16) : "";
      const key = `${model}|${provider}|${promptTokens}|${completionTokens}|${minute}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }

    recent.push({
      timestamp, model, provider, promptTokens, completionTokens,
      cachedTokens: tokens.cached_tokens || tokens.cache_read_input_tokens || 0,
      status: row.status || "ok",
    });
    if (recent.length === RECENT_REQUEST_LIMIT) break;
  }
  return recent;
}

/**
 * What links a row to the call the client made: the route name they asked for and
 * the id of the stored request detail. `requestedModel` is for callers whose price
 * must not depend on the route name.
 */
function requestMeta(entry) {
  const publicModel = entry.publicModel || entry.requestedModel;
  return {
    ...(typeof publicModel === "string" ? { publicModel: publicModel.slice(0, 200) } : {}),
    ...(entry.detailId ? { detailId: entry.detailId } : {}),
  };
}

export async function saveRequestUsage(entry) {
  try {
    const db = await getAdapter();

    if (!entry.timestamp) entry.timestamp = new Date().toISOString();
    entry.cost = await calculateRequestCost(entry.provider, entry.model, entry.tokens, entry.publicModel);

    const tokens = entry.tokens || {};
    const promptTokens = tokens.prompt_tokens || tokens.input_tokens || 0;
    const completionTokens = tokens.completion_tokens || tokens.output_tokens || 0;

    let inserted = false;

    // All 3 writes (history insert, daily upsert, lifetime counter) in ONE transaction.
    // better-sqlite3 is sync → no JS yield mid-transaction → no race in same process.
    db.transaction(() => {
      // Each image completion is already reported once, even when two finish in the same millisecond.
      const existing = !isImageRequest(entry) && db.get(
        `SELECT id, endpoint FROM usageHistory
         WHERE timestamp = ?
           AND COALESCE(provider, '') = COALESCE(?, '')
           AND COALESCE(model, '') = COALESCE(?, '')
           AND COALESCE(connectionId, '') = COALESCE(?, '')
           AND COALESCE(apiKey, '') = COALESCE(?, '')
           AND promptTokens = ?
           AND completionTokens = ?
         ORDER BY id DESC LIMIT 1`,
        [
          entry.timestamp, entry.provider || null, entry.model || null,
          entry.connectionId || null, entry.apiKey || null,
          promptTokens, completionTokens,
        ]
      );

      if (existing) {
        if (!existing.endpoint && entry.endpoint) {
          db.run(`UPDATE usageHistory SET endpoint = ? WHERE id = ?`, [entry.endpoint, existing.id]);
        }
        return;
      }

      db.run(
        `INSERT INTO usageHistory(timestamp, provider, model, connectionId, apiKey, endpoint, promptTokens, completionTokens, cost, status, tokens, meta) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.timestamp, entry.provider || null, entry.model || null,
          entry.connectionId || null, entry.apiKey || null, entry.endpoint || null,
          promptTokens, completionTokens, entry.cost || 0, entry.status || "ok",
          stringifyJson(tokens), stringifyJson(requestMeta(entry)),
        ]
      );

      const dateKey = getLocalDateKey(entry.timestamp);
      const row = db.get(`SELECT data FROM usageDaily WHERE dateKey = ?`, [dateKey]);
      const day = row ? parseJson(row.data, {}) : {
        requests: 0, promptTokens: 0, completionTokens: 0, cost: 0,
        byProvider: {}, byModel: {}, byAccount: {}, byApiKey: {}, byEndpoint: {},
      };
      aggregateEntryToDay(day, entry);
      db.run(`INSERT INTO usageDaily(dateKey, data) VALUES(?, ?) ON CONFLICT(dateKey) DO UPDATE SET data = excluded.data`, [dateKey, stringifyJson(day)]);

      // Atomic counter increment in same transaction
      const cur = db.get(`SELECT value FROM _meta WHERE key = 'totalRequestsLifetime'`);
      const next = (cur ? parseInt(cur.value, 10) : 0) + 1;
      db.run(`INSERT INTO _meta(key, value) VALUES('totalRequestsLifetime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [String(next)]);
      inserted = true;
    });

    if (inserted) {
      pushToRing(entry);
      scheduleStatsEvent("update", 250);
      if (entry.cost > 0 && entry.apiKey) {
        debitOwnerForApiKeyUsage(entry.apiKey, entry.cost, {
          provider: entry.provider || null,
          model: entry.model || null,
          endpoint: entry.endpoint || null,
        }).catch((err) => {
          console.error("Failed to debit account credit:", err?.message || err);
        });
      }
    }
  } catch (e) {
    console.error("Failed to save usage stats:", e);
  }
}

/** Map an upstream HTTP status onto the taxonomy `normalizeUsageStatus` reads. */
export function classifyFailureStatus(statusCode) {
  const code = Number(statusCode);
  if (code === 429) return "rate_limited";
  if (Number.isFinite(code) && code > 0) return `error_${code}`;
  return "error";
}

/**
 * Record a failed request so success-rate readouts reflect reality.
 *
 * Until this existed, `usageHistory` only ever received successful requests
 * (`saveUsageStats` bails when both token counts are zero and is never reached
 * on an error path), which made every `byStatus` readout a structural 100%
 * success.
 *
 * The row is aggregated into `usageDaily` and the lifetime counter exactly like
 * a successful one, because `totalRequests` is summed from `usageHistory` for
 * short periods but from `usageDaily` for long ones — updating only one of them
 * would make the same number disagree with itself depending on the range.
 * Tokens and cost are zero, so the token/spend tiles are untouched; only the
 * request count grows, which is correct: a failed call is still a call made.
 */
export async function saveRequestFailure(entry = {}) {
  try {
    const db = await getAdapter();
    const timestamp = entry.timestamp || new Date().toISOString();
    const status = entry.status || classifyFailureStatus(entry.statusCode);

    db.transaction(() => {
      // A retried attempt can land on the same millisecond as its predecessor;
      // dedupe on the full identity so one failure is not counted twice.
      const existing = db.get(
        `SELECT id FROM usageHistory
         WHERE timestamp = ?
           AND COALESCE(provider, '') = COALESCE(?, '')
           AND COALESCE(model, '') = COALESCE(?, '')
           AND COALESCE(connectionId, '') = COALESCE(?, '')
           AND COALESCE(apiKey, '') = COALESCE(?, '')
           AND COALESCE(status, '') = COALESCE(?, '')
         LIMIT 1`,
        [
          timestamp, entry.provider || null, entry.model || null,
          entry.connectionId || null, entry.apiKey || null, status,
        ],
      );
      if (existing) return;

      db.run(
        `INSERT INTO usageHistory(timestamp, provider, model, connectionId, apiKey, endpoint, promptTokens, completionTokens, cost, status, tokens, meta) VALUES(?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)`,
        [
          timestamp, entry.provider || null, entry.model || null,
          entry.connectionId || null, entry.apiKey || null, entry.endpoint || null,
          status,
          stringifyJson({}),
          stringifyJson({
            ...requestMeta(entry),
            failure: true,
            statusCode: Number(entry.statusCode) || null,
            message: typeof entry.message === "string" ? entry.message.slice(0, 500) : null,
          }),
        ],
      );

      const dayEntry = {
        provider: entry.provider,
        model: entry.model,
        connectionId: entry.connectionId,
        apiKey: entry.apiKey,
        endpoint: entry.endpoint,
        tokens: {},
        cost: 0,
      };
      const dateKey = getLocalDateKey(timestamp);
      const row = db.get(`SELECT data FROM usageDaily WHERE dateKey = ?`, [dateKey]);
      const day = row ? parseJson(row.data, {}) : {
        requests: 0, promptTokens: 0, completionTokens: 0, cost: 0,
        byProvider: {}, byModel: {}, byAccount: {}, byApiKey: {}, byEndpoint: {},
      };
      aggregateEntryToDay(day, dayEntry);
      db.run(`INSERT INTO usageDaily(dateKey, data) VALUES(?, ?) ON CONFLICT(dateKey) DO UPDATE SET data = excluded.data`, [dateKey, stringifyJson(day)]);

      const cur = db.get(`SELECT value FROM _meta WHERE key = 'totalRequestsLifetime'`);
      const next = (cur ? parseInt(cur.value, 10) : 0) + 1;
      db.run(`INSERT INTO _meta(key, value) VALUES('totalRequestsLifetime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [String(next)]);
    });

    scheduleStatsEvent("update", 250);
  } catch (e) {
    // Telemetry must never break the request it is describing.
    console.error("Failed to save request failure:", e?.message || e);
  }
}

const DEFAULT_USAGE_RETENTION_DAYS = 180;
const PRUNE_BATCH = 5000;

/**
 * Drop per-request usage rows older than the retention window.
 *
 * `usageHistory` had no delete path at all — one row per request, four indexes,
 * kept forever. The daily rollup in `usageDaily` is what every chart and total
 * actually reads for older windows, and it is tiny (one row per day), so the
 * raw rows can age out without losing any headline number. Only per-request
 * drill-down beyond the window is lost.
 *
 * Deletes in batches so a first run on a large table cannot hold one long write
 * lock. Returns the number of rows removed.
 */
export async function pruneUsageHistory({ retentionDays, vacuum = false } = {}) {
  let days = retentionDays;
  if (!Number.isFinite(days)) {
    try {
      const { getSettings } = await import("./settingsRepo.js");
      const settings = await getSettings();
      days = Number(settings?.usageRetentionDays);
    } catch {
      days = DEFAULT_USAGE_RETENTION_DAYS;
    }
  }
  if (!Number.isFinite(days)) days = DEFAULT_USAGE_RETENTION_DAYS;
  if (days <= 0) return 0;

  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const db = await getAdapter();
  let removed = 0;

  try {
    for (;;) {
      let batch = 0;
      db.transaction(() => {
        const rows = db.all(
          `SELECT id FROM usageHistory WHERE timestamp < ? ORDER BY timestamp ASC LIMIT ?`,
          [cutoff, PRUNE_BATCH],
        );
        if (!rows.length) return;
        const placeholders = rows.map(() => "?").join(", ");
        db.run(`DELETE FROM usageHistory WHERE id IN (${placeholders})`, rows.map((r) => r.id));
        batch = rows.length;
      });
      if (!batch) break;
      removed += batch;
      if (batch < PRUNE_BATCH) break;
    }

    // SQLite never returns freed pages to the filesystem on its own, so a prune
    // that deletes hundreds of thousands of rows otherwise shrinks nothing.
    if (removed > 0 && vacuum) {
      try {
        db.exec("VACUUM");
      } catch (e) {
        console.warn("[usageRepo] VACUUM after prune failed:", e?.message || e);
      }
    }
  } catch (e) {
    console.error("[usageRepo] usageHistory prune failed:", e?.message || e);
  }

  if (removed > 0) console.log(`[usageRepo] pruned ${removed} usageHistory rows older than ${days}d`);
  return removed;
}

export async function getUsageHistory(filter = {}) {
  const db = await getAdapter();
  const conds = [];
  const params = [];

  if (filter.provider) { conds.push("provider = ?"); params.push(filter.provider); }
  if (filter.model) { conds.push("model = ?"); params.push(filter.model); }
  if (filter.startDate) { conds.push("timestamp >= ?"); params.push(new Date(filter.startDate).toISOString()); }
  if (filter.endDate) { conds.push("timestamp <= ?"); params.push(new Date(filter.endDate).toISOString()); }

  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const rows = db.all(`SELECT timestamp, provider, model, connectionId, apiKey, endpoint, cost, status, tokens FROM usageHistory ${where} ORDER BY id ASC`, params);

  return rows.map((r) => ({
    timestamp: r.timestamp, provider: r.provider, model: r.model,
    connectionId: r.connectionId, apiKeyMasked: maskApiKey(r.apiKey), endpoint: r.endpoint,
    cost: r.cost, status: r.status, tokens: parseJson(r.tokens, {}),
  }));
}

function loadDaysInRange(adapter, maxDays) {
  if (maxDays == null) {
    return adapter.all(`SELECT dateKey, data FROM usageDaily`);
  }
  const today = new Date();
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() - maxDays + 1);
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}-${String(cutoff.getDate()).padStart(2, "0")}`;
  return adapter.all(`SELECT dateKey, data FROM usageDaily WHERE dateKey >= ?`, [cutoffKey]);
}

/** Period → ISO cutoff (null = no lower bound / all time). */
export function getPeriodCutoffIso(period) {
  if (period === "all") return null;
  if (period === "today") {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return startOfDay.toISOString();
  }
  const ms = PERIOD_MS[period];
  if (!ms) return null;
  return new Date(Date.now() - ms).toISOString();
}

/**
 * apiKeyFilter: null = all keys; "__local__" = no key; string = one exact key;
 * string[] = any key in the account.
 * @param {string} [opts.column="apiKey"] column / qualified name (e.g. "uh.apiKey")
 */
function buildApiKeyClause(apiKeyFilter, { leadingAnd = true, column = "apiKey" } = {}) {
  if (apiKeyFilter == null || apiKeyFilter === "") {
    return { clause: "", params: [] };
  }
  const prefix = leadingAnd ? " AND " : "";
  if (Array.isArray(apiKeyFilter)) {
    if (apiKeyFilter.length === 0) return { clause: `${prefix}1=0`, params: [] };
    const placeholders = apiKeyFilter.map(() => "?").join(", ");
    return { clause: `${prefix}${column} IN (${placeholders})`, params: apiKeyFilter };
  }
  if (apiKeyFilter === "__local__") {
    return { clause: `${prefix}(${column} IS NULL OR ${column} = '')`, params: [] };
  }
  if (apiKeyFilter === "__none__") {
    return { clause: `${prefix}1=0`, params: [] };
  }
  return { clause: `${prefix}${column} = ?`, params: [apiKeyFilter] };
}

export function percentileSorted(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const w = idx - lo;
  return sorted[lo] * (1 - w) + sorted[hi] * w;
}

const CHART_STACK_COLORS = [
  "#7c3aed", "#16a34a", "#f59e0b", "#2563eb", "#dc2626", "#71717a",
];

function attachQualityAndUserStats(stats, db, period, apiKeyFilter, apiKeyMap = {}) {
  const cutoff = getPeriodCutoffIso(period);

  // --- status + byUser from usageHistory ---
  const histConds = [];
  const histParams = [];
  if (cutoff) {
    histConds.push("uh.timestamp >= ?");
    histParams.push(cutoff);
  }
  const histAk = buildApiKeyClause(apiKeyFilter, { leadingAnd: false, column: "uh.apiKey" });
  if (histAk.clause) {
    histConds.push(histAk.clause);
    histParams.push(...histAk.params);
  }
  const histWhere = histConds.length ? `WHERE ${histConds.join(" AND ")}` : "";

  const statusRows = db.all(
    `SELECT uh.status AS status, COUNT(*) AS count
       FROM usageHistory uh
       ${histWhere}
      GROUP BY uh.status`,
    histParams,
  );
  const byStatus = { success: 0, error: 0, rate_limited: 0, other: 0 };
  for (const row of statusRows) {
    byStatus[normalizeUsageStatus(row.status)] += Number(row.count) || 0;
  }
  stats.byStatus = byStatus;

  const userRows = db.all(
    `SELECT
        CASE
          WHEN u.id IS NOT NULL THEN u.id
          WHEN uh.apiKey IS NULL OR uh.apiKey = '' THEN '__local__'
          ELSE '__unassigned__'
        END AS userId,
        COALESCE(u.username,
          CASE
            WHEN uh.apiKey IS NULL OR uh.apiKey = '' THEN 'Local / system'
            ELSE 'Unassigned key'
          END
        ) AS username,
        COALESCE(u.email, '') AS email,
        COUNT(*) AS requests,
        COALESCE(SUM(uh.promptTokens), 0) AS promptTokens,
        COALESCE(SUM(uh.completionTokens), 0) AS completionTokens,
        COALESCE(SUM(uh.cost), 0) AS cost,
        MAX(uh.timestamp) AS lastUsed
       FROM usageHistory uh
       LEFT JOIN apiKeys ak ON ak.key = uh.apiKey
       LEFT JOIN users u ON u.id = ak.ownerUserId
       ${histWhere}
      GROUP BY userId
      ORDER BY requests DESC`,
    histParams,
  );
  stats.byUser = {};
  for (const row of userRows) {
    stats.byUser[row.userId] = {
      userId: row.userId,
      username: row.username,
      email: row.email || "",
      requests: Number(row.requests) || 0,
      promptTokens: Number(row.promptTokens) || 0,
      completionTokens: Number(row.completionTokens) || 0,
      cachedTokens: 0,
      cost: Number(row.cost) || 0,
      lastUsed: row.lastUsed || null,
    };
  }

  // --- latency p50/p95 from requestDetails ---
  const detConds = [];
  const detParams = [];
  if (cutoff) {
    detConds.push("rd.timestamp >= ?");
    detParams.push(cutoff);
  }
  const detAk = buildApiKeyClause(apiKeyFilter, { leadingAnd: false, column: "rd.apiKey" });
  if (detAk.clause) {
    detConds.push(detAk.clause);
    detParams.push(...detAk.params);
  }
  const detWhere = detConds.length ? `WHERE ${detConds.join(" AND ")}` : "";
  const latencyRows = db.all(
    `SELECT
        rd.status AS status,
        rd.model AS model,
        CASE
          WHEN json_valid(rd.data)
          THEN CAST(json_extract(rd.data, '$.latency.total') AS REAL)
          ELSE NULL
        END AS totalMs
       FROM requestDetails rd
       ${detWhere}`,
    detParams,
  );

  const allLat = [];
  const okLat = [];
  const errLat = [];
  const okLatByModel = new Map();
  for (const row of latencyRows) {
    const bucket = normalizeUsageStatus(row.status);
    const ms = Number(row.totalMs);
    // Records saved without a timing read as 0 and would pull the median down.
    if (!Number.isFinite(ms) || ms <= 0) continue;
    allLat.push(ms);
    if (bucket === "success") {
      okLat.push(ms);
      // Per-model spread uses successful calls only: a fast-failing 429 would
      // otherwise drag a slow model's p50 down and hide the real wait.
      const model = row.model || "unknown";
      if (!okLatByModel.has(model)) okLatByModel.set(model, []);
      okLatByModel.get(model).push(ms);
    } else if (bucket === "error" || bucket === "rate_limited") errLat.push(ms);
  }
  allLat.sort((a, b) => a - b);
  okLat.sort((a, b) => a - b);
  errLat.sort((a, b) => a - b);

  const mkLat = (arr) => ({
    count: arr.length,
    p50: percentileSorted(arr, 0.5),
    p95: percentileSorted(arr, 0.95),
    avg: arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : null,
  });
  stats.latency = {
    all: mkLat(allLat),
    success: mkLat(okLat),
    error: mkLat(errLat),
    // Busiest models first; a chart has room for a handful, not every model.
    byModel: [...okLatByModel.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8)
      .map(([model, samples]) => ({ model, ...mkLat(samples.sort((a, b) => a - b)) })),
  };
}

function emptyChartBucket(label) {
  return { label, tokens: 0, cost: 0, requests: 0, promptTokens: 0, completionTokens: 0, byModel: {} };
}

/** groupKey: usually the model id (falls back to provider, then "unknown"). */
function addChartSample(bucket, groupKey, promptTokens, completionTokens, cost) {
  const p = Number(promptTokens) || 0;
  const c2 = Number(completionTokens) || 0;
  const t = p + c2;
  const cost2 = Number(cost) || 0;
  bucket.tokens += t;
  bucket.cost += cost2;
  bucket.requests += 1;
  bucket.promptTokens += p;
  bucket.completionTokens += c2;
  const key = groupKey || "unknown";
  if (!bucket.byModel[key]) bucket.byModel[key] = { tokens: 0, cost: 0, requests: 0 };
  bucket.byModel[key].tokens += t;
  bucket.byModel[key].cost += cost2;
  bucket.byModel[key].requests += 1;
}

function finalizeChartBuckets(buckets, topN = 5) {
  const totals = {};
  for (const b of buckets) {
    for (const [id, vals] of Object.entries(b.byModel || {})) {
      if (!totals[id]) totals[id] = 0;
      totals[id] += vals.requests || 0;
    }
  }
  const ranked = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, topN).map(([id]) => id);
  const topSet = new Set(top);
  const hasOther = ranked.some(([id]) => !topSet.has(id));
  const stackKeys = hasOther ? [...top, "other"] : top;

  const points = buckets.map((b) => {
    const point = {
      label: b.label,
      tokens: b.tokens || 0,
      cost: b.cost || 0,
      requests: b.requests || 0,
      promptTokens: b.promptTokens || 0,
      completionTokens: b.completionTokens || 0,
    };
    for (const key of stackKeys) {
      point[`t_${key}`] = 0;
      point[`c_${key}`] = 0;
      point[`r_${key}`] = 0;
    }
    for (const [id, vals] of Object.entries(b.byModel || {})) {
      const key = topSet.has(id) ? id : "other";
      if (!stackKeys.includes(key)) continue;
      point[`t_${key}`] += vals.tokens || 0;
      point[`c_${key}`] += vals.cost || 0;
      point[`r_${key}`] += vals.requests || 0;
    }
    return point;
  });

  const series = stackKeys.map((id, i) => ({
    id,
    name: id === "other" ? "Other" : id,
    color: CHART_STACK_COLORS[i % CHART_STACK_COLORS.length],
  }));

  return { points, series };
}

// Match the dashboard's local calendar days, except for the rolling 24h window.
function usageStart(period) {
  if (period === "all") return "";
  if (period === "24h") return new Date(Date.now() - PERIOD_MS["24h"]).toISOString();
  const days = { today: 1, "7d": 7, "30d": 30, "60d": 60 }[period];
  if (!days) return getPeriodCutoffIso(period) || "";
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  return start.toISOString();
}

/**
 * Per-key totals. `ownerUserId` confines the result to one account's keys;
 * `charged` counts what the balance paid instead of listed-rate cost.
 */
export async function getKeyUsage(period = "7d", keyId = null, ownerUserId = null, { charged = false } = {}) {
  const db = await getAdapter();
  const conds = [];
  const params = [usageStart(period)];
  if (keyId !== null) { conds.push("k.id = ?"); params.push(keyId); }
  if (ownerUserId) { conds.push("k.ownerUserId = ?"); params.push(ownerUserId); }
  // Keep the time predicate in the join so inactive keys still have a row.
  return db.all(
    `SELECT k.id AS keyId, k.name AS keyName, COUNT(h.id) AS requests,
            COALESCE(SUM(h.promptTokens), 0) AS promptTokens,
            COALESCE(SUM(h.completionTokens), 0) AS completionTokens,
            COALESCE(SUM(${charged ? CHARGED_USD_SQL("h.cost") : "h.cost"}), 0) AS cost, MAX(h.timestamp) AS lastUsed
     FROM apiKeys k
     LEFT JOIN usageHistory h ON h.apiKey = k.key AND h.timestamp >= ?
     ${conds.length ? `WHERE ${conds.join(" AND ")}` : ""}
     GROUP BY k.id, k.name ORDER BY k.createdAt, k.id`,
    params
  );
}

/**
 * Rows as their account sees them: the route it called instead of the upstream
 * model, no provider or connection, and the charge instead of the listed cost.
 */
async function createAccountView() {
  const routeName = await createRouteNamer();
  return (row) => ({ ...row, model: routeName(row), provider: null, connectionId: null, cost: chargedUsd(row.cost) });
}

/** An allowlist: whatever is added to the stats later stays internal until named here. */
function toAccountStats(stats) {
  const withoutProvider = (rows) => Object.fromEntries(
    Object.entries(rows).map(([key, { provider, ...row }]) => [key, row]),
  );
  return {
    totalRequests: stats.totalRequests,
    totalPromptTokens: stats.totalPromptTokens,
    totalCompletionTokens: stats.totalCompletionTokens,
    totalCachedTokens: stats.totalCachedTokens,
    totalCost: stats.totalCost,
    byStatus: stats.byStatus,
    ...(stats.activity && { activity: stats.activity }),
    byModel: withoutProvider(stats.byModel),
    byApiKey: withoutProvider(stats.byApiKey),
    byEndpoint: withoutProvider(stats.byEndpoint),
    last10Minutes: stats.last10Minutes,
    recentRequests: stats.recentRequests.map(({ provider, ...row }) => row),
  };
}

/**
 * @param {string|object|null} [options] a key id (upstream contract: unknown id returns null),
 *   or `{ apiKeyFilter, forceHistory, accountView }` where apiKeyFilter follows buildApiKeyClause
 *   and accountView returns only what the owner of those keys may see.
 */
export async function getUsageStats(period = "all", options = {}) {
  const keyId = typeof options === "string" ? options : null;
  let apiKeyFilter = keyId === null ? options?.apiKeyFilter ?? null : null;
  const accountView = keyId === null && options?.accountView === true ? await createAccountView() : null;
  const view = (rows) => (accountView ? rows.map(accountView) : rows);
  const db = await getAdapter();

  const [{ getProviderConnections }, { getApiKeys }, { getProviderNodes }] = await Promise.all([
    import("./connectionsRepo.js"),
    import("./apiKeysRepo.js"),
    import("./nodesRepo.js"),
  ]);

  let allConnections = [];
  try { allConnections = await getProviderConnections(); } catch {}
  const connectionMap = {};
  for (const c of allConnections) connectionMap[c.id] = c.name || c.email || c.id;

  const providerNodeNameMap = {};
  try {
    const nodes = await getProviderNodes();
    for (const n of nodes) if (n.id && n.name) providerNodeNameMap[n.id] = n.name;
  } catch {}

  let allApiKeys = [];
  try { allApiKeys = await getApiKeys(); } catch (error) {
    if (keyId !== null) throw error;
  }
  const apiKeyMap = {};
  for (const k of allApiKeys) {
    if (k.key) apiKeyMap[k.key.trim()] = { name: k.name, id: k.id, createdAt: k.createdAt };
  }

  const selected = keyId === null ? null : allApiKeys.find((k) => k.id === keyId);
  if (keyId !== null && !selected?.key) return null;
  // Live pending/error state is global and cannot be attributed to one key.
  // Report rows are keyed by key id (or the masked key once it is deleted): the
  // raw secret must never travel to the browser as an object key.
  const apiKeyBucketId = (key, model, provider) =>
    `${apiKeyMap[key.trim()]?.id ?? maskApiKey(key)}|${model}|${provider || "unknown"}`;
  const pending = selected || accountView ? { byAccount: {}, byModel: {} } : pendingRequests;

  // recentRequests from live history (last 100 entries enough for 20 deduped)
  if (selected) apiKeyFilter = selected.key;
  const recentAk = buildApiKeyClause(apiKeyFilter, { leadingAnd: false });
  const recentRows = db.all(
    `SELECT timestamp, provider, model, endpoint, tokens, status${accountView ? ", meta" : ""} FROM usageHistory ${recentAk.clause ? `WHERE ${recentAk.clause}` : ""} ORDER BY id DESC LIMIT ${recentAk.clause ? 200 : 100}`,
    recentAk.params,
  );
  const recentRequests = buildRecentRequests(view(recentRows), { every: Boolean(accountView) });

  const stats = {
    totalRequests: 0,
    totalPromptTokens: 0, totalCompletionTokens: 0, totalCachedTokens: 0, totalCost: 0,
    byProvider: {}, byModel: {}, byAccount: {}, byApiKey: {}, byEndpoint: {},
    last10Minutes: [],
    pending,
    activeRequests: [],
    recentRequests,
    errorProvider: !selected && (Date.now() - lastErrorProvider.ts < ERROR_HIGHLIGHT_MS) ? lastErrorProvider.provider : "",
  };

  // Active requests
  for (const [connectionId, models] of Object.entries(pending.byAccount)) {
    for (const [modelKey, count] of Object.entries(models)) {
      if (count > 0) {
        const accountName = connectionMap[connectionId] || `Account ${connectionId.slice(0, 8)}...`;
        const match = modelKey.match(/^(.*) \((.*)\)$/);
        stats.activeRequests.push({
          model: match ? match[1] : modelKey,
          provider: match ? match[2] : "unknown",
          account: accountName, count,
        });
      }
    }
  }

  // last10Minutes — query 10min window
  const now = new Date();
  const currentMinuteStart = new Date(Math.floor(now.getTime() / 60000) * 60000);
  const tenMinutesAgo = new Date(currentMinuteStart.getTime() - 9 * 60 * 1000);
  const bucketMap = {};
  for (let i = 0; i < 10; i++) {
    const ts = currentMinuteStart.getTime() - (9 - i) * 60 * 1000;
    bucketMap[ts] = { requests: 0, promptTokens: 0, completionTokens: 0, cost: 0 };
    stats.last10Minutes.push(bucketMap[ts]);
  }
  const last10Ak = buildApiKeyClause(apiKeyFilter);
  const recent10 = db.all(
    `SELECT timestamp, promptTokens, completionTokens, cost FROM usageHistory WHERE timestamp >= ? AND timestamp <= ?${last10Ak.clause}`,
    [tenMinutesAgo.toISOString(), now.toISOString(), ...last10Ak.params]
  );
  for (const r of view(recent10)) {
    const tt = new Date(r.timestamp).getTime();
    const minuteStart = Math.floor(tt / 60000) * 60000;
    if (bucketMap[minuteStart]) {
      bucketMap[minuteStart].requests++;
      bucketMap[minuteStart].promptTokens += r.promptTokens || 0;
      bucketMap[minuteStart].completionTokens += r.completionTokens || 0;
      bucketMap[minuteStart].cost += r.cost || 0;
    }
  }

  // Daily summary is fast but only valid for whole-day windows; sub-day/odd periods
  // (5m/15m/1h/6h/12h/24h/3d/14d/today) fall through to the live usageHistory scan below.
  // When an API key filter is active, always aggregate from usageHistory.
  const DAILY_SUMMARY_PERIODS = new Set(["7d", "30d", "60d", "all"]);
  const useDailySummary = !apiKeyFilter
    && !accountView
    && options?.forceHistory !== true
    && DAILY_SUMMARY_PERIODS.has(period);

  if (useDailySummary) {
    // "all" → maxDays null → load every usageDaily row (stats API already accepts "all")
    const periodDays = { "7d": 7, "30d": 30, "60d": 60 };
    const maxDays = period === "all" ? null : (periodDays[period] || null);
    const dayRows = loadDaysInRange(db, maxDays);

    for (const dr of dayRows) {
      const dateKey = dr.dateKey;
      const day = parseJson(dr.data, {});
      stats.totalPromptTokens += day.promptTokens || 0;
      stats.totalCompletionTokens += day.completionTokens || 0;
      stats.totalCachedTokens += day.cachedTokens || 0;
      stats.totalCost += day.cost || 0;

      for (const [prov, p] of Object.entries(day.byProvider || {})) {
        if (!stats.byProvider[prov]) stats.byProvider[prov] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, lastUsed: dateKey };
        stats.byProvider[prov].requests += p.requests || 0;
        stats.byProvider[prov].promptTokens += p.promptTokens || 0;
        stats.byProvider[prov].completionTokens += p.completionTokens || 0;
        stats.byProvider[prov].cachedTokens += p.cachedTokens || 0;
        stats.byProvider[prov].cost += p.cost || 0;
        if (dateKey > (stats.byProvider[prov].lastUsed || "")) stats.byProvider[prov].lastUsed = dateKey;
      }

      for (const [mk, m] of Object.entries(day.byModel || {})) {
        const rawModel = m.rawModel || mk.split("|")[0];
        const provider = m.provider || mk.split("|")[1] || "";
        const statsKey = provider ? `${rawModel} (${provider})` : rawModel;
        const providerDisplayName = providerNodeNameMap[provider] || provider;
        if (!stats.byModel[statsKey]) {
          stats.byModel[statsKey] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel, provider: providerDisplayName, ...(provider && { providerId: provider }), lastUsed: dateKey };
        }
        stats.byModel[statsKey].requests += m.requests || 0;
        stats.byModel[statsKey].promptTokens += m.promptTokens || 0;
        stats.byModel[statsKey].completionTokens += m.completionTokens || 0;
        stats.byModel[statsKey].cachedTokens += m.cachedTokens || 0;
        stats.byModel[statsKey].cost += m.cost || 0;
        if (dateKey > (stats.byModel[statsKey].lastUsed || "")) stats.byModel[statsKey].lastUsed = dateKey;
      }

      for (const [connId, a] of Object.entries(day.byAccount || {})) {
        const accountName = connectionMap[connId] || `Account ${connId.slice(0, 8)}...`;
        const rawModel = a.rawModel || "";
        const provider = a.provider || "";
        const providerDisplayName = providerNodeNameMap[provider] || provider;
        const accountKey = `${rawModel} (${provider} - ${accountName})`;
        if (!stats.byAccount[accountKey]) {
          stats.byAccount[accountKey] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel, provider: providerDisplayName, connectionId: connId, accountName, lastUsed: dateKey };
        }
        stats.byAccount[accountKey].requests += a.requests || 0;
        stats.byAccount[accountKey].promptTokens += a.promptTokens || 0;
        stats.byAccount[accountKey].completionTokens += a.completionTokens || 0;
        stats.byAccount[accountKey].cachedTokens += a.cachedTokens || 0;
        stats.byAccount[accountKey].cost += a.cost || 0;
        if (dateKey > (stats.byAccount[accountKey].lastUsed || "")) stats.byAccount[accountKey].lastUsed = dateKey;
      }

      for (const [rawKey, ak] of Object.entries(day.byApiKey || {})) {
        const akKey = ak.apiKey ? apiKeyBucketId(ak.apiKey, ak.rawModel, ak.provider) : rawKey;
        const rawModel = ak.rawModel || "";
        const provider = ak.provider || "";
        const providerDisplayName = providerNodeNameMap[provider] || provider;
        const apiKeyVal = ak.apiKey ? ak.apiKey.trim() : null;
        const keyInfo = apiKeyVal ? apiKeyMap[apiKeyVal] : null;
        const apiKeyMasked = maskApiKey(apiKeyVal);
        const keyName = keyInfo?.name || (apiKeyVal ? (apiKeyMasked || apiKeyVal.slice(0, 8) + "...") : "Local (No API Key)");
        const apiKeyKey = apiKeyMasked || "local-no-key";
        if (!stats.byApiKey[akKey]) {
          stats.byApiKey[akKey] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel, provider: providerDisplayName, apiKeyMasked, keyName, apiKeyKey, lastUsed: dateKey };
        }
        stats.byApiKey[akKey].requests += ak.requests || 0;
        stats.byApiKey[akKey].promptTokens += ak.promptTokens || 0;
        stats.byApiKey[akKey].completionTokens += ak.completionTokens || 0;
        stats.byApiKey[akKey].cachedTokens += ak.cachedTokens || 0;
        stats.byApiKey[akKey].cost += ak.cost || 0;
        if (dateKey > (stats.byApiKey[akKey].lastUsed || "")) stats.byApiKey[akKey].lastUsed = dateKey;
      }

      for (const [epKey, ep] of Object.entries(day.byEndpoint || {})) {
        const endpoint = ep.endpoint || epKey.split("|")[0] || "Unknown";
        const rawModel = ep.rawModel || "";
        const provider = ep.provider || "";
        const providerDisplayName = providerNodeNameMap[provider] || provider;
        if (!stats.byEndpoint[epKey]) {
          stats.byEndpoint[epKey] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, endpoint, rawModel, provider: providerDisplayName, lastUsed: dateKey };
        }
        stats.byEndpoint[epKey].requests += ep.requests || 0;
        stats.byEndpoint[epKey].promptTokens += ep.promptTokens || 0;
        stats.byEndpoint[epKey].completionTokens += ep.completionTokens || 0;
        stats.byEndpoint[epKey].cachedTokens += ep.cachedTokens || 0;
        stats.byEndpoint[epKey].cost += ep.cost || 0;
        if (dateKey > (stats.byEndpoint[epKey].lastUsed || "")) stats.byEndpoint[epKey].lastUsed = dateKey;
      }
    }

    // Overlay precise lastUsed timestamps from history
    const overlayCutoff = maxDays ? Date.now() - maxDays * 86400000 : 0;
    const histRows = db.all(
      `SELECT timestamp, provider, model, connectionId, apiKey, endpoint FROM usageHistory WHERE timestamp >= ?`,
      [new Date(overlayCutoff).toISOString()]
    );
    for (const e of histRows) {
      const ts = e.timestamp;
      const modelKey = e.provider ? `${e.model} (${e.provider})` : e.model;
      if (stats.byModel[modelKey] && new Date(ts) > new Date(stats.byModel[modelKey].lastUsed)) stats.byModel[modelKey].lastUsed = ts;

      if (e.connectionId) {
        const accountName = connectionMap[e.connectionId] || `Account ${e.connectionId.slice(0, 8)}...`;
        const accountKey = `${e.model} (${e.provider} - ${accountName})`;
        if (stats.byAccount[accountKey] && new Date(ts) > new Date(stats.byAccount[accountKey].lastUsed)) stats.byAccount[accountKey].lastUsed = ts;
      }

      const apiKeyKey = (e.apiKey && typeof e.apiKey === "string")
        ? apiKeyBucketId(e.apiKey, e.model, e.provider)
        : "local-no-key";
      if (stats.byApiKey[apiKeyKey] && new Date(ts) > new Date(stats.byApiKey[apiKeyKey].lastUsed)) stats.byApiKey[apiKeyKey].lastUsed = ts;

      const endpoint = e.endpoint || "Unknown";
      const endpointKey = `${endpoint}|${e.model}|${e.provider || "unknown"}`;
      if (stats.byEndpoint[endpointKey] && new Date(ts) > new Date(stats.byEndpoint[endpointKey].lastUsed)) stats.byEndpoint[endpointKey].lastUsed = ts;
    }
  } else {
    // 24h / today / (any period with apiKey filter): live history
    const cutoff = getPeriodCutoffIso(period);
    const conds = [];
    const params = [];
    if (cutoff) {
      conds.push("timestamp >= ?");
      params.push(cutoff);
    }
    const historyAk = buildApiKeyClause(apiKeyFilter, { leadingAnd: false });
    if (historyAk.clause) {
      conds.push(historyAk.clause);
      params.push(...historyAk.params);
    }
    const where = conds.length ? ` WHERE ${conds.join(" AND ")}` : "";
    if (Number.isInteger(options?.activityOffset)) stats.activity = createActivity(period, options.activityOffset, cutoff);
    const filtered = db.all(
      `SELECT timestamp, provider, model, connectionId, apiKey, endpoint, promptTokens, completionTokens, cost, tokens${stats.activity ? ", status" : ""}${accountView ? ", meta" : ""} FROM usageHistory${where}`,
      params
    );

    for (const r of view(filtered)) {
      const generated = stats.activity && addActivity(stats.activity, r, isImageRequest(r));
      const tokens = parseJson(r.tokens, {}) || {};
      const promptTokens = tokens.prompt_tokens || tokens.input_tokens || r.promptTokens || 0;
      const completionTokens = tokens.completion_tokens || tokens.output_tokens || r.completionTokens || 0;
      const cachedTokens = tokens.cached_tokens || tokens.cache_read_input_tokens || 0;
      const entryCost = r.cost || 0;
      const providerDisplayName = providerNodeNameMap[r.provider] || r.provider;

      stats.totalPromptTokens += promptTokens;
      stats.totalCompletionTokens += completionTokens;
      stats.totalCachedTokens += cachedTokens;
      stats.totalCost += entryCost;

      if (!stats.byProvider[r.provider]) stats.byProvider[r.provider] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, lastUsed: r.timestamp };
      stats.byProvider[r.provider].requests++;
      stats.byProvider[r.provider].promptTokens += promptTokens;
      stats.byProvider[r.provider].completionTokens += completionTokens;
      stats.byProvider[r.provider].cachedTokens += cachedTokens;
      stats.byProvider[r.provider].cost += entryCost;
      if (new Date(r.timestamp) > new Date(stats.byProvider[r.provider].lastUsed || 0)) {
        stats.byProvider[r.provider].lastUsed = r.timestamp;
      }

      const modelKey = r.provider ? `${r.model} (${r.provider})` : r.model;
      if (!stats.byModel[modelKey]) {
        stats.byModel[modelKey] = {
          requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel: r.model,
          provider: providerDisplayName, lastUsed: r.timestamp,
          // `provider` is a display name; filters and links need the id.
          ...(!accountView && r.provider && { providerId: r.provider }),
        };
      }
      stats.byModel[modelKey].requests++;
      if (generated) stats.byModel[modelKey].images = (stats.byModel[modelKey].images || 0) + 1;
      stats.byModel[modelKey].promptTokens += promptTokens;
      stats.byModel[modelKey].completionTokens += completionTokens;
      stats.byModel[modelKey].cachedTokens += cachedTokens;
      stats.byModel[modelKey].cost += entryCost;
      if (new Date(r.timestamp) > new Date(stats.byModel[modelKey].lastUsed)) stats.byModel[modelKey].lastUsed = r.timestamp;

      if (r.connectionId) {
        const accountName = connectionMap[r.connectionId] || `Account ${r.connectionId.slice(0, 8)}...`;
        const accountKey = `${r.model} (${r.provider} - ${accountName})`;
        if (!stats.byAccount[accountKey]) {
          stats.byAccount[accountKey] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel: r.model, provider: providerDisplayName, connectionId: r.connectionId, accountName, lastUsed: r.timestamp };
        }
        stats.byAccount[accountKey].requests++;
        stats.byAccount[accountKey].promptTokens += promptTokens;
        stats.byAccount[accountKey].completionTokens += completionTokens;
        stats.byAccount[accountKey].cachedTokens += cachedTokens;
        stats.byAccount[accountKey].cost += entryCost;
        if (new Date(r.timestamp) > new Date(stats.byAccount[accountKey].lastUsed)) stats.byAccount[accountKey].lastUsed = r.timestamp;
      }

      if (r.apiKey && typeof r.apiKey === "string") {
        const apiKeyVal = r.apiKey.trim();
        const keyInfo = apiKeyMap[apiKeyVal];
        const apiKeyMasked = maskApiKey(apiKeyVal);
        const keyName = keyInfo?.name || apiKeyMasked || r.apiKey.slice(0, 8) + "...";
        // Filtered reports use the public ID. Preserve legacy buckets otherwise.
        const akKey = apiKeyBucketId(r.apiKey, r.model, r.provider);
        if (!stats.byApiKey[akKey]) {
          stats.byApiKey[akKey] = {
            requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel: r.model,
            provider: providerDisplayName, apiKeyMasked, keyName, apiKeyKey: apiKeyMasked, lastUsed: r.timestamp,
            ...(stats.activity && accountView && keyInfo?.id && { keyId: keyInfo.id }),
          };
        }
        const ake = stats.byApiKey[akKey];
        if (generated) ake.images = (ake.images || 0) + 1;
        ake.requests++; ake.promptTokens += promptTokens; ake.completionTokens += completionTokens; ake.cachedTokens += cachedTokens; ake.cost += entryCost;
        if (new Date(r.timestamp) > new Date(ake.lastUsed)) ake.lastUsed = r.timestamp;
      } else {
        if (!stats.byApiKey["local-no-key"]) {
          stats.byApiKey["local-no-key"] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, rawModel: r.model, provider: providerDisplayName, apiKeyMasked: null, keyName: "Local (No API Key)", apiKeyKey: "local-no-key", lastUsed: r.timestamp };
        }
        const ake = stats.byApiKey["local-no-key"];
        ake.requests++; ake.promptTokens += promptTokens; ake.completionTokens += completionTokens; ake.cachedTokens += cachedTokens; ake.cost += entryCost;
        if (new Date(r.timestamp) > new Date(ake.lastUsed)) ake.lastUsed = r.timestamp;
      }

      const endpoint = r.endpoint || "Unknown";
      const epKey = `${endpoint}|${r.model}|${r.provider || "unknown"}`;
      if (!stats.byEndpoint[epKey]) {
        stats.byEndpoint[epKey] = { requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0, endpoint, rawModel: r.model, provider: providerDisplayName, lastUsed: r.timestamp };
      }
      const epe = stats.byEndpoint[epKey];
      epe.requests++; epe.promptTokens += promptTokens; epe.completionTokens += completionTokens; epe.cachedTokens += cachedTokens; epe.cost += entryCost;
      if (new Date(r.timestamp) > new Date(epe.lastUsed)) epe.lastUsed = r.timestamp;
    }
  }

  stats.totalRequests = Object.values(stats.byProvider).reduce((sum, p) => sum + (p.requests || 0), 0);

  // Enrich provider rows with display name for table view.
  for (const [provId, row] of Object.entries(stats.byProvider)) {
    row.providerId = provId;
    row.provider = providerNodeNameMap[provId] || provId;
    row.rawModel = "—";
    if (!row.lastUsed) row.lastUsed = null;
  }

  attachQualityAndUserStats(stats, db, period, apiKeyFilter, apiKeyMap);
  return accountView ? toAccountStats(stats) : stats;
}

/**
 * Public model leaderboard: aggregate per-model usage across the whole system
 * inside one period window, ranked by requests (or total tokens).
 *
 * Same dual-source strategy as getUsageStats: whole-day windows (7d/30d/all)
 * read the forever-kept `usageDaily` rollups (`usageHistory` is pruned by
 * retention, so rollups are the only complete long-range source), while
 * sub-day windows scan the timestamp-indexed live history. For whole-day
 * windows the history query runs only as a lastUsed overlay — every insert
 * lands in both stores, so adding counts from both would double them.
 *
 * Deliberately excludes every user-identifying dimension (API key, owner,
 * connection/account) — this feeds an unauthenticated endpoint. Provider is
 * deliberately not a ranking dimension; matching model names share one row.
 *
 * @param {string} [period="7d"]
 * @param {{ sort?: "requests"|"tokens" }} [options]
 */
export async function getModelRanking(period = "7d", options = {}) {
  const db = await getAdapter();
  const sort = options.sort === "tokens" ? "tokens" : "requests";

  // The leaderboard ranks the route the client called ("gemini"), not the
  // upstream model behind it.
  const routeName = await createRouteNamer();

  const acc = new Map();
  const bucketFor = (row) => {
    const key = routeName(row);
    let entry = acc.get(key);
    if (!entry) {
      entry = {
        rawModel: key,
        requests: 0,
        promptTokens: 0,
        completionTokens: 0,
        cachedTokens: 0,
        cost: 0,
        lastUsed: "",
      };
      acc.set(key, entry);
    }
    return entry;
  };

  const DAILY_SUMMARY_PERIODS = new Set(["7d", "30d", "all"]);
  if (DAILY_SUMMARY_PERIODS.has(period)) {
    const periodDays = { "7d": 7, "30d": 30 };
    const maxDays = period === "all" ? null : (periodDays[period] || null);
    for (const dr of loadDaysInRange(db, maxDays)) {
      const day = parseJson(dr.data, {});
      for (const [mk, m] of Object.entries(day.byModel || {})) {
        const rawModel = m.rawModel || mk.split("|")[0];
        const entry = bucketFor({ model: rawModel });
        entry.requests += m.requests || 0;
        entry.promptTokens += m.promptTokens || 0;
        entry.completionTokens += m.completionTokens || 0;
        entry.cachedTokens += m.cachedTokens || 0;
        entry.cost += m.cost || 0;
        if (dr.dateKey > entry.lastUsed) entry.lastUsed = dr.dateKey;
      }
    }
  }

  // Live history contributes differently per source path:
  //  - sub-day windows: history IS the dataset (rollups are whole-day only);
  //  - whole-day windows: rollups are authoritative — history must NOT add
  //    counts again (every insert lands in both stores), it only refines
  //    lastUsed to precise timestamps.
  const cutoff = getPeriodCutoffIso(period);
  const histConds = [];
  const histParams = [];
  if (cutoff) {
    histConds.push("timestamp >= ?");
    histParams.push(cutoff);
  }
  const histWhere = histConds.length ? `WHERE ${histConds.join(" AND ")}` : "";
  const histRows = db.all(
    `SELECT timestamp, model, promptTokens, completionTokens, cost, tokens, meta
       FROM usageHistory ${histWhere}`,
    histParams,
  );
  for (const r of histRows) {
    // Rollups have no called name, so whole-day windows group by the model alone.
    const entry = bucketFor(DAILY_SUMMARY_PERIODS.has(period) ? { model: r.model } : r);

    if (!DAILY_SUMMARY_PERIODS.has(period)) {
      const tokens = parseJson(r.tokens, {}) || {};
      // Canonical columns are always written on insert; the JSON blob only
      // matters as a fallback (cached tokens never get a column).
      const promptTokens = Number(r.promptTokens) || tokens.prompt_tokens || tokens.input_tokens || 0;
      const completionTokens = Number(r.completionTokens) || tokens.completion_tokens || tokens.output_tokens || 0;
      const cachedTokens = tokens.cached_tokens || tokens.cache_read_input_tokens || 0;

      entry.requests += 1;
      entry.promptTokens += promptTokens;
      entry.completionTokens += completionTokens;
      entry.cachedTokens += cachedTokens;
      entry.cost += r.cost || 0;
    }

    if (r.timestamp > entry.lastUsed) entry.lastUsed = r.timestamp;
  }

  const models = [...acc.values()]
    .filter((e) => e.requests > 0)
    .map((e) => ({
      rank: 0,
      model: e.rawModel,
      requests: e.requests,
      promptTokens: e.promptTokens,
      completionTokens: e.completionTokens,
      totalTokens: e.promptTokens + e.completionTokens,
      cachedTokens: e.cachedTokens,
      cost: e.cost,
      lastUsed: e.lastUsed || null,
    }));

  const scoreOf = sort === "tokens"
    ? (m) => m.totalTokens
    : (m) => m.requests;
  models.sort((a, b) => scoreOf(b) - scoreOf(a) || String(a.model).localeCompare(String(b.model)));
  models.forEach((m, i) => { m.rank = i + 1; });

  const totals = models.reduce(
    (sums, m) => ({
      requests: sums.requests + m.requests,
      promptTokens: sums.promptTokens + m.promptTokens,
      completionTokens: sums.completionTokens + m.completionTokens,
    }),
    { requests: 0, promptTokens: 0, completionTokens: 0 },
  );

  return {
    period,
    sort,
    generatedAt: new Date().toISOString(),
    totalRequests: totals.requests,
    totalPromptTokens: totals.promptTokens,
    totalCompletionTokens: totals.completionTokens,
    totalTokens: totals.promptTokens + totals.completionTokens,
    models,
  };
}

/**
 * One aggregate row per key-owning account: lifetime totals, windowed totals, and
 * last request timestamp. Cheap enough for the admin Accounts list, which needs
 * per-user activity without running the full `getUsageStats` pipeline per user.
 * @param {string} [period="30d"] window used for the `*InPeriod` fields
 * @param {object} [filters]
 * @param {string} [filters.model] count only requests to this model (lifetime and window)
 * @param {string} [filters.provider] count only requests to this provider
 * @param {string} [filters.startDate] window start; overrides `period`
 * @param {string} [filters.endDate] window end (inclusive)
 * @returns {Promise<Record<string, object>>} keyed by userId
 */
export async function getUsageByOwner(period = "30d", filters = {}) {
  const db = await getAdapter();
  const startIso = toIsoOrNull(filters.startDate) || getPeriodCutoffIso(period) || "";
  const endIso = toIsoOrNull(filters.endDate);

  // The window predicate appears in several aggregates, each needing its own params.
  const inWindow = endIso ? "uh.timestamp >= ? AND uh.timestamp <= ?" : "uh.timestamp >= ?";
  const windowParams = endIso ? [startIso, endIso] : [startIso];

  const scopeConds = ["ak.ownerUserId IS NOT NULL"];
  const scopeParams = [];
  if (filters.model) { scopeConds.push("uh.model = ?"); scopeParams.push(filters.model); }
  if (filters.provider) { scopeConds.push("uh.provider = ?"); scopeParams.push(filters.provider); }
  const scopeWhere = scopeConds.join(" AND ");

  const rows = db.all(
    `SELECT ak.ownerUserId AS userId,
            COUNT(*) AS requests,
            COALESCE(SUM(uh.promptTokens), 0) AS promptTokens,
            COALESCE(SUM(uh.completionTokens), 0) AS completionTokens,
            COALESCE(SUM(uh.cost), 0) AS cost,
            COALESCE(SUM(CASE WHEN ${inWindow} THEN 1 ELSE 0 END), 0) AS requestsInPeriod,
            COALESCE(SUM(CASE WHEN ${inWindow} THEN uh.cost ELSE 0 END), 0) AS costInPeriod,
            COALESCE(SUM(CASE WHEN ${inWindow} THEN COALESCE(uh.promptTokens, 0) + COALESCE(uh.completionTokens, 0) ELSE 0 END), 0) AS tokensInPeriod,
            MAX(uh.timestamp) AS lastUsed
       FROM usageHistory uh
       JOIN apiKeys ak ON ak.key = uh.apiKey
      WHERE ${scopeWhere}
      GROUP BY ak.ownerUserId`,
    [...windowParams, ...windowParams, ...windowParams, ...scopeParams],
  );

  // Per-account model mix inside the window: drives the "top model" column and
  // the distinct-model count without a second pass over every row in JS.
  const modelRows = db.all(
    `SELECT ak.ownerUserId AS userId, uh.model AS model, COUNT(*) AS requests
       FROM usageHistory uh
       JOIN apiKeys ak ON ak.key = uh.apiKey
      WHERE ${scopeWhere} AND ${inWindow}
      GROUP BY ak.ownerUserId, uh.model`,
    [...scopeParams, ...windowParams],
  );
  const modelMix = {};
  for (const row of modelRows) {
    const mix = modelMix[row.userId] || (modelMix[row.userId] = { topModel: null, topRequests: 0, modelCount: 0 });
    const requests = Number(row.requests) || 0;
    mix.modelCount += 1;
    if (requests > mix.topRequests) {
      mix.topModel = row.model || "unknown";
      mix.topRequests = requests;
    }
  }

  const byOwner = {};
  for (const row of rows) {
    const mix = modelMix[row.userId];
    byOwner[row.userId] = {
      userId: row.userId,
      requests: Number(row.requests) || 0,
      promptTokens: Number(row.promptTokens) || 0,
      completionTokens: Number(row.completionTokens) || 0,
      cost: Number(row.cost) || 0,
      requestsInPeriod: Number(row.requestsInPeriod) || 0,
      costInPeriod: Number(row.costInPeriod) || 0,
      tokensInPeriod: Number(row.tokensInPeriod) || 0,
      topModel: mix?.topModel || null,
      topModelRequests: mix?.topRequests || 0,
      modelCount: mix?.modelCount || 0,
      lastUsed: row.lastUsed || null,
    };
  }
  return byOwner;
}

/**
 * Values a usage filter can offer: models and providers that actually appear in
 * the account scope, busiest first. Read from `usageHistory` (one narrow row per
 * request) rather than `requestDetails`, whose JSON blobs are far heavier.
 * @param {object} [options]
 * @param {null|string|string[]} [options.apiKeyFilter] same contract as `buildApiKeyClause`
 */
export async function getUsageFacets(options = {}) {
  const db = await getAdapter();
  const ak = buildApiKeyClause(options.apiKeyFilter ?? null, { leadingAnd: false, column: "uh.apiKey" });
  const scope = ak.clause ? `${ak.clause} AND ` : "";

  const models = db.all(
    `SELECT uh.model AS value, COUNT(*) AS count
       FROM usageHistory uh
      WHERE ${scope}uh.model IS NOT NULL AND uh.model <> ''
      GROUP BY uh.model
      ORDER BY count DESC
      LIMIT 300`,
    ak.params,
  );
  const providers = db.all(
    `SELECT uh.provider AS value, COUNT(*) AS count
       FROM usageHistory uh
      WHERE ${scope}uh.provider IS NOT NULL AND uh.provider <> ''
      GROUP BY uh.provider
      ORDER BY count DESC`,
    ak.params,
  );

  const nodeNames = {};
  try {
    const { getProviderNodes } = await import("./nodesRepo.js");
    for (const node of await getProviderNodes()) {
      if (node?.id && node?.name) nodeNames[node.id] = node.name;
    }
  } catch {}

  return {
    models: models.map((row) => ({ value: row.value, label: row.value, count: Number(row.count) || 0 })),
    providers: providers.map((row) => ({
      value: row.value,
      label: providerLabel(row.value, nodeNames),
      count: Number(row.count) || 0,
    })),
    statuses: [
      { value: "success", label: "Succeeded" },
      { value: "error", label: "Failed" },
      { value: "rate_limited", label: "Rate limited" },
    ],
  };
}

export async function getSystemUsageOverview(period = "today") {
  const db = await getAdapter();
  const cutoff = getPeriodCutoffIso(period);
  const where = cutoff ? "WHERE uh.timestamp >= ?" : "";
  const params = cutoff ? [cutoff] : [];

  // Cache columns live inside the JSON `tokens` blob rather than their own
  // columns, and providers disagree on the key (OpenAI-style `cached_tokens` vs
  // Claude-style `cache_read_input_tokens`), so both are folded here. Summed in
  // SQL — the alternative is scanning every row into JS just to add two numbers.
  const summary = db.get(
    `SELECT COUNT(*) AS requests,
            COALESCE(SUM(uh.promptTokens), 0) AS promptTokens,
            COALESCE(SUM(uh.completionTokens), 0) AS completionTokens,
            COALESCE(SUM(${CACHED_TOKENS_SQL("uh.tokens")}), 0) AS cachedTokens,
            COALESCE(SUM(${CACHE_WRITE_TOKENS_SQL("uh.tokens")}), 0) AS cacheCreationTokens,
            COALESCE(SUM(uh.cost), 0) AS cost
       FROM usageHistory uh ${where}`,
    params,
  ) || {};

  const userRows = db.all(
    `SELECT identity,
            MAX(username) AS username,
            MAX(email) AS email,
            GROUP_CONCAT(DISTINCT apiKeyName) AS apiKeyNames,
            COUNT(*) AS requests,
            COALESCE(SUM(promptTokens), 0) AS promptTokens,
            COALESCE(SUM(completionTokens), 0) AS completionTokens,
            COALESCE(SUM(cachedTokens), 0) AS cachedTokens,
            COALESCE(SUM(cacheCreationTokens), 0) AS cacheCreationTokens,
            COALESCE(SUM(cost), 0) AS cost,
            MAX(timestamp) AS lastRequest
       FROM (
         SELECT CASE
                  WHEN u.id IS NOT NULL THEN u.id
                  WHEN uh.apiKey IS NULL OR uh.apiKey = '' THEN '__local__'
                  ELSE '__unassigned__'
                END AS identity,
                COALESCE(u.username, CASE WHEN uh.apiKey IS NULL OR uh.apiKey = '' THEN 'Local / system' ELSE 'Unassigned key' END) AS username,
                COALESCE(u.email, '') AS email,
                COALESCE(ak.name, CASE WHEN uh.apiKey IS NULL OR uh.apiKey = '' THEN 'No API key' ELSE 'Unknown key' END) AS apiKeyName,
                uh.promptTokens,
                uh.completionTokens,
                ${CACHED_TOKENS_SQL("uh.tokens")} AS cachedTokens,
                ${CACHE_WRITE_TOKENS_SQL("uh.tokens")} AS cacheCreationTokens,
                uh.cost,
                uh.timestamp
           FROM usageHistory uh
           LEFT JOIN apiKeys ak ON ak.key = uh.apiKey
           LEFT JOIN users u ON u.id = ak.ownerUserId
           ${where}
       )
      GROUP BY identity
      ORDER BY requests DESC, username ASC`,
    params,
  );

  const keyRows = db.all(
    `SELECT ak.key, ak.name AS apiKeyName, u.id AS userId, u.username, u.email
       FROM apiKeys ak
       LEFT JOIN users u ON u.id = ak.ownerUserId`,
  );
  const keyMap = new Map(keyRows.map((row) => [row.key, row]));
  const activeByIdentity = new Map();
  for (const [key, models] of Object.entries(pendingRequestsByApiKey)) {
    const keyInfo = keyMap.get(key);
    const identity = keyInfo?.userId || (key === "__local__" ? "__local__" : "__unassigned__");
    const active = Object.values(models).reduce((sum, count) => sum + count, 0);
    if (active <= 0) continue;
    const current = activeByIdentity.get(identity) || {
      activeRequests: 0,
      username: keyInfo?.username || (identity === "__local__" ? "Local / system" : "Unassigned key"),
      email: keyInfo?.email || "",
      apiKeyName: keyInfo?.apiKeyName || (identity === "__local__" ? "No API key" : "Unknown key"),
    };
    current.activeRequests += active;
    activeByIdentity.set(identity, current);
  }

  const users = userRows.map((row) => ({
    id: row.identity,
    username: row.username,
    email: row.email,
    apiKeys: row.apiKeyNames ? row.apiKeyNames.split(",") : [],
    requests: row.requests || 0,
    activeRequests: activeByIdentity.get(row.identity)?.activeRequests || 0,
    promptTokens: row.promptTokens || 0,
    completionTokens: row.completionTokens || 0,
    cachedTokens: row.cachedTokens || 0,
    cacheCreationTokens: row.cacheCreationTokens || 0,
    cost: row.cost || 0,
    lastRequest: row.lastRequest,
  }));
  const knownUserIds = new Set(users.map((user) => user.id));
  for (const [identity, active] of activeByIdentity) {
    if (knownUserIds.has(identity)) continue;
    users.push({
      id: identity,
      username: active.username,
      email: active.email,
      apiKeys: [active.apiKeyName],
      requests: 0,
      activeRequests: active.activeRequests,
      promptTokens: 0,
      completionTokens: 0,
      cachedTokens: 0,
      cacheCreationTokens: 0,
      cost: 0,
      lastRequest: null,
    });
  }
  users.sort((a, b) => b.activeRequests - a.activeRequests || b.requests - a.requests);

  const { logs: recent } = await getRequestLogsPage({
    period,
    page: 1,
    pageSize: 50,
  });

  return {
    summary: {
      requests: summary.requests || 0,
      promptTokens: summary.promptTokens || 0,
      completionTokens: summary.completionTokens || 0,
      cachedTokens: summary.cachedTokens || 0,
      cacheCreationTokens: summary.cacheCreationTokens || 0,
      cost: summary.cost || 0,
      activeRequests: users.reduce((sum, user) => sum + user.activeRequests, 0),
      activeUsers: users.filter((user) => user.activeRequests > 0).length,
    },
    users,
    recent,
  };
}

function queryHistoryChartRows(db, startIso, apiKeyFilter, accountView) {
  const conds = [];
  const params = [];
  if (startIso) {
    conds.push("timestamp >= ?");
    params.push(startIso);
  }
  const historyAk = buildApiKeyClause(apiKeyFilter, { leadingAnd: false });
  if (historyAk.clause) {
    conds.push(historyAk.clause);
    params.push(...historyAk.params);
  }
  const where = conds.length ? ` WHERE ${conds.join(" AND ")}` : "";
  const rows = db.all(
    `SELECT timestamp, provider, model, promptTokens, completionTokens, cost, apiKey${accountView ? ", meta" : ""} FROM usageHistory${where}`,
    params
  );
  return accountView ? rows.map(accountView) : rows;
}

function buildBucketsFromRows(rows, startTime, endTime, bucketCount, bucketMs, labelFn, clampLast = false) {
  const buckets = Array.from({ length: bucketCount }, (_, i) => emptyChartBucket(labelFn(startTime + i * bucketMs)));
  for (const r of rows) {
    const t = new Date(r.timestamp).getTime();
    if (t < startTime || t >= endTime) continue;
    let idx = Math.floor((t - startTime) / bucketMs);
    if (clampLast) idx = Math.min(idx, bucketCount - 1);
    if (idx < 0 || idx >= bucketCount) continue;
    addChartSample(
      buckets[idx],
      r.model || r.provider || "unknown",
      r.promptTokens || 0,
      r.completionTokens || 0,
      r.cost || 0,
    );
  }
  return buckets;
}

/**
 * Per-bucket time series for the selected period: overall requests/tokens/cost,
 * plus a top-N "by model" breakdown (t_/c_/r_ prefixed keys) for stacked series.
 * `accountView` works as in getUsageStats.
 */
export async function getChartData(period = "7d", options = {}) {
  const apiKeyFilter = options.apiKeyFilter ?? null;
  const accountView = options.accountView === true ? await createAccountView() : null;
  const db = await getAdapter();
  const now = Date.now();
  const hourLabel = (ts) => new Date(ts).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  const dayLabel = (ts) => new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  if (period === "today") {
    const bucketCount = 24;
    const bucketMs = 3600000;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startTime = startOfDay.getTime();
    const endTime = startTime + bucketCount * bucketMs;
    const rows = queryHistoryChartRows(db, new Date(startTime).toISOString(), apiKeyFilter, accountView);
    const buckets = buildBucketsFromRows(rows, startTime, endTime, bucketCount, bucketMs, hourLabel);
    return finalizeChartBuckets(buckets);
  }

  if (period === "all") {
    const rows = queryHistoryChartRows(db, null, apiKeyFilter, accountView);
    if (rows.length === 0) return { points: [], series: [] };
    const minTs = Math.min(...rows.map((r) => new Date(r.timestamp).getTime()));
    const startOfMinDay = new Date(minTs);
    startOfMinDay.setHours(0, 0, 0, 0);
    const startTime = startOfMinDay.getTime();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const bucketMs = 86400000;
    const bucketCount = Math.max(1, Math.round((today.getTime() - startTime) / bucketMs) + 1);
    const endTime = startTime + bucketCount * bucketMs;
    const buckets = buildBucketsFromRows(rows, startTime, endTime, bucketCount, bucketMs, dayLabel, true);
    return finalizeChartBuckets(buckets);
  }

  const config = CHART_BUCKET_CONFIG[period] || CHART_BUCKET_CONFIG["7d"];
  const { bucketMs, bucketCount } = config;
  const daily = bucketMs >= 86400000;
  let startTime = now - bucketCount * bucketMs;
  if (daily) {
    // Calendar days ending today, the same days getUsageStats sums. Rolling
    // 24-hour buckets would file this morning's calls under yesterday's label.
    const firstDay = new Date(now);
    firstDay.setHours(0, 0, 0, 0);
    firstDay.setDate(firstDay.getDate() - (bucketCount - 1));
    startTime = firstDay.getTime();
  }
  const labelFn = daily ? dayLabel : hourLabel;
  const rows = queryHistoryChartRows(db, new Date(startTime).toISOString(), apiKeyFilter, accountView);
  const buckets = buildBucketsFromRows(rows, startTime, now + 1, bucketCount, bucketMs, labelFn, true);
  return finalizeChartBuckets(buckets);
}

function formatLogDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

// No-op: request log is now derived from usageHistory table on read.
export async function appendRequestLog() {}

/**
 * One page of the admin request log, newest first.
 * @param {object} [filters]
 * @param {string} [filters.userId] owning account (via the API key); "__unassigned__" / "__local__" for keyless rows
 * @param {string} [filters.apiKeyId]
 * @param {string} [filters.model]
 * @param {string} [filters.provider]
 * @param {string} [filters.status] one of USAGE_STATUS_BUCKETS
 * @param {string} [filters.startDate] overrides `period` when set
 * @param {string} [filters.endDate]
 */
export async function getRequestLogsPage({ period = "all", page = 1, pageSize = 30, filters = {} } = {}) {
  const db = await getAdapter();
  const conds = [];
  const params = [];
  const startIso = toIsoOrNull(filters.startDate) || getPeriodCutoffIso(period);
  const endIso = toIsoOrNull(filters.endDate);
  if (startIso) { conds.push("rd.timestamp >= ?"); params.push(startIso); }
  if (endIso) { conds.push("rd.timestamp <= ?"); params.push(endIso); }
  if (filters.model) { conds.push("rd.model = ?"); params.push(filters.model); }
  if (filters.provider) { conds.push("rd.provider = ?"); params.push(filters.provider); }
  const statusClause = filters.status ? statusBucketClause("rd.status", filters.status) : null;
  if (statusClause) conds.push(statusClause);
  if (filters.apiKeyId) { conds.push("ak.id = ?"); params.push(filters.apiKeyId); }
  if (filters.userId === "__local__") {
    conds.push("(rd.apiKey IS NULL OR rd.apiKey = '')");
  } else if (filters.userId === "__unassigned__") {
    conds.push("rd.apiKey IS NOT NULL AND rd.apiKey <> '' AND ak.ownerUserId IS NULL");
  } else if (filters.userId) {
    conds.push("ak.ownerUserId = ?");
    params.push(filters.userId);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  // The count only needs the key join when a filter reads from it; skipping it
  // keeps the unfiltered count a plain index scan on large tables.
  const needsKeyJoin = Boolean(filters.apiKeyId || filters.userId);
  const countJoin = needsKeyJoin ? "LEFT JOIN apiKeys ak ON ak.key = rd.apiKey" : "";
  const normalizedPageSize = Math.max(1, Math.min(100, Number(pageSize) || 30));
  const requestedPage = Math.max(1, Number(page) || 1);
  const countRow = db.get(
    `SELECT COUNT(*) AS totalItems FROM requestDetails rd ${countJoin} ${where}`,
    params,
  );
  const totalItems = countRow?.totalItems || 0;
  const totalPages = Math.ceil(totalItems / normalizedPageSize);
  const normalizedPage = Math.min(requestedPage, Math.max(totalPages, 1));
  const offset = (normalizedPage - 1) * normalizedPageSize;

  const details = db.all(
    `SELECT rd.id AS detailId, rd.timestamp, rd.provider, rd.model, rd.connectionId,
            rd.apiKey, rd.status, rd.data, ak.name AS apiKeyName, u.username, u.email
       FROM requestDetails rd
       LEFT JOIN apiKeys ak ON ak.key = rd.apiKey
       LEFT JOIN users u ON u.id = ak.ownerUserId
       ${where}
      ORDER BY rd.timestamp DESC
      LIMIT ? OFFSET ?`,
    [...params, normalizedPageSize, offset],
  );

  const pagination = {
    page: normalizedPage,
    pageSize: normalizedPageSize,
    totalItems,
    totalPages,
    hasNext: normalizedPage < totalPages,
    hasPrev: normalizedPage > 1,
  };
  if (details.length === 0) return { logs: [], pagination };

  // Custom providers are stored under a generated id, so a readable label needs
  // the node rows. Loaded once per page, and only when there is a page to label.
  const nodeNames = {};
  try {
    const { getProviderNodes } = await import("./nodesRepo.js");
    for (const node of await getProviderNodes()) {
      if (node?.id && node?.name) nodeNames[node.id] = node.name;
    }
  } catch {}

  const times = details.map((detail) => new Date(detail.timestamp).getTime()).filter(Number.isFinite);
  const oldest = Math.min(...times) - 60_000;
  const newest = Math.max(...times) + 60_000;
  const usageRows = db.all(
    `SELECT uh.timestamp, uh.provider, uh.model, uh.connectionId, uh.apiKey,
            uh.promptTokens, uh.completionTokens, uh.cost, uh.tokens,
            ak.name AS apiKeyName, u.username, u.email
       FROM usageHistory uh
       LEFT JOIN apiKeys ak ON ak.key = uh.apiKey
       LEFT JOIN users u ON u.id = ak.ownerUserId
      WHERE uh.timestamp >= ? AND uh.timestamp <= ?
      ORDER BY uh.timestamp DESC`,
    [new Date(oldest).toISOString(), new Date(newest).toISOString()],
  );
  const usageByRequest = new Map();
  const usageByRequestWithoutKey = new Map();
  for (const row of usageRows) {
    const baseParts = [row.provider || "", row.model || "", row.connectionId || ""];
    const key = [...baseParts, row.apiKey || ""].join("\u001f");
    const looseKey = baseParts.join("\u001f");
    const bucket = usageByRequest.get(key) || [];
    const looseBucket = usageByRequestWithoutKey.get(looseKey) || [];
    bucket.push(row);
    looseBucket.push(row);
    usageByRequest.set(key, bucket);
    usageByRequestWithoutKey.set(looseKey, looseBucket);
  }

  const logs = details.map((detail) => {
    const baseParts = [
      detail.provider || "",
      detail.model || "",
      detail.connectionId || "",
    ];
    const key = [...baseParts, detail.apiKey || ""].join("\u001f");
    const detailTime = new Date(detail.timestamp).getTime();
    const candidates = detail.apiKey
      ? usageByRequest.get(key) || []
      : usageByRequestWithoutKey.get(baseParts.join("\u001f")) || [];
    let usage = null;
    let nearestDelta = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
      const delta = Math.abs(new Date(candidate.timestamp).getTime() - detailTime);
      if (delta < nearestDelta) {
        usage = candidate;
        nearestDelta = delta;
      }
    }
    if (nearestDelta > 60_000) usage = null;

    const parsedDetail = parseJson(detail.data, {});
    const tokens = {
      ...parseJson(usage?.tokens, {}),
      ...(parsedDetail.tokens || {}),
    };

    return {
      detailId: detail.detailId,
      timestamp: detail.timestamp,
      model: detail.model || "-",
      provider: detail.provider || "-",
      // Raw id stays on `provider`; this is what a UI should render.
      providerName: detail.provider ? providerLabel(detail.provider, nodeNames) : "-",
      username: detail.username || usage?.username || ((detail.apiKey || usage?.apiKey) ? "Unassigned key" : "Local / system"),
      email: detail.email || usage?.email || "",
      apiKeyName: detail.apiKeyName || usage?.apiKeyName || ((detail.apiKey || usage?.apiKey) ? "Unknown key" : "No API key"),
      inputTokens: getInputTokens(tokens) || usage?.promptTokens || 0,
      cachedTokens: getCachedTokens(tokens),
      cacheCreationTokens: getCacheCreationTokens(tokens),
      outputTokens: tokens?.completion_tokens || tokens?.output_tokens || usage?.completionTokens || 0,
      cost: Number.isFinite(usage?.cost) ? usage.cost : null,
      status: detail.status || "-",
      timingMs: Number.isFinite(parsedDetail.latency?.total) ? parsedDetail.latency.total : null,
      mode: parsedDetail.request?.stream === true ? "stream" : parsedDetail.request?.stream === false ? "sync" : "-",
    };
  });

  return { logs, pagination };
}

export async function getRecentLogs(limit = 200) {
  try {
    const { logs } = await getRequestLogsPage({
      period: "all",
      page: 1,
      pageSize: limit,
    });
    return logs;
  } catch (e) {
    console.error("[usageRepo] getRecentLogs failed:", e.message);
    return [];
  }
}
