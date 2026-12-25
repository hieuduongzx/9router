import { getAdapter } from "../driver.js";
import { redactReasoning } from "../../../../open-sse/utils/requestLogger.js";
import { parseJson, stringifyJson } from "../helpers/jsonCol.js";
import { calculateRequestCost, calculateRequestCostBreakdown } from "./usageRepo.js";
import { providerLabel } from "../../../shared/utils/providerLabel.js";
import { statusBucketClause } from "../helpers/statusBuckets.js";
import { extractThinking } from "open-sse/translator/concerns/thinkingUnified.js";

const DEFAULT_MAX_RECORDS = 200;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_FLUSH_INTERVAL_MS = 5000;
const DEFAULT_MAX_JSON_SIZE = 5 * 1024;
const CONFIG_CACHE_TTL_MS = 5000;

let cachedConfig = null;
let cachedConfigTs = 0;

async function getObservabilityConfig() {
  if (cachedConfig && (Date.now() - cachedConfigTs) < CONFIG_CACHE_TTL_MS) return cachedConfig;
  try {
    const { getSettings } = await import("./settingsRepo.js");
    const settings = await getSettings();
    const envRequestLogs = process.env.ENABLE_REQUEST_LOGS;
    if (envRequestLogs !== undefined) {
      const enabled = envRequestLogs.toLowerCase() === "true";
      cachedConfig = {
        enabled,
        maxRecords: settings.observabilityMaxRecords || parseInt(process.env.OBSERVABILITY_MAX_RECORDS || String(DEFAULT_MAX_RECORDS), 10),
        batchSize: settings.observabilityBatchSize || parseInt(process.env.OBSERVABILITY_BATCH_SIZE || String(DEFAULT_BATCH_SIZE), 10),
        flushIntervalMs: settings.observabilityFlushIntervalMs || parseInt(process.env.OBSERVABILITY_FLUSH_INTERVAL_MS || String(DEFAULT_FLUSH_INTERVAL_MS), 10),
        maxJsonSize: (settings.observabilityMaxJsonSize || parseInt(process.env.OBSERVABILITY_MAX_JSON_SIZE || "5", 10)) * 1024,
      };
      cachedConfigTs = Date.now();
      return cachedConfig;
    }
    const envFallback = process.env.OBSERVABILITY_ENABLED !== "false";
    const uiFlag = typeof settings.enableObservability === "boolean";
    const enabled = uiFlag
      ? settings.enableObservability
      : envFallback;

    cachedConfig = {
      enabled,
      maxRecords: settings.observabilityMaxRecords || parseInt(process.env.OBSERVABILITY_MAX_RECORDS || String(DEFAULT_MAX_RECORDS), 10),
      batchSize: settings.observabilityBatchSize || parseInt(process.env.OBSERVABILITY_BATCH_SIZE || String(DEFAULT_BATCH_SIZE), 10),
      flushIntervalMs: settings.observabilityFlushIntervalMs || parseInt(process.env.OBSERVABILITY_FLUSH_INTERVAL_MS || String(DEFAULT_FLUSH_INTERVAL_MS), 10),
      maxJsonSize: (settings.observabilityMaxJsonSize || parseInt(process.env.OBSERVABILITY_MAX_JSON_SIZE || "5", 10)) * 1024,
    };
  } catch {
    cachedConfig = {
      enabled: false,
      maxRecords: DEFAULT_MAX_RECORDS,
      batchSize: DEFAULT_BATCH_SIZE,
      flushIntervalMs: DEFAULT_FLUSH_INTERVAL_MS,
      maxJsonSize: DEFAULT_MAX_JSON_SIZE,
    };
  }
  cachedConfigTs = Date.now();
  return cachedConfig;
}

let writeBuffer = [];
let flushTimer = null;
let isFlushing = false;

function sanitizeHeaders(headers) {
  if (!headers || typeof headers !== "object") return {};
  const sensitiveKeys = ["authorization", "x-api-key", "cookie", "token", "api-key"];
  const sanitized = { ...headers };
  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some((s) => key.toLowerCase().includes(s))) delete sanitized[key];
  }
  return sanitized;
}

export const __test__ = { sanitizeHeaders };

function generateDetailId(model) {
  const timestamp = new Date().toISOString();
  const random = Math.random().toString(36).substring(2, 8);
  const modelPart = model ? model.replace(/[^a-zA-Z0-9-]/g, "-") : "unknown";
  return `${timestamp}-${random}-${modelPart}`;
}

function truncateField(obj, maxSize) {
  let redacted = false;
  const str = JSON.stringify(obj || {}, function (key, value) {
    const safe = redactReasoning.call(this, key, value);
    if (safe !== value) redacted = true;
    return safe;
  });
  if (str.length > maxSize) {
    return { _truncated: true, _originalSize: str.length, _preview: str.substring(0, 200) };
  }
  return redacted ? JSON.parse(str) : obj || {};
}

/**
 * Truncating the whole request config throws away `stream`, `max_tokens`, `tools`
 * and friends — the cheap scalars that explain a request — because one large
 * `messages` array blew the size budget. Keep those, summarize the bulk.
 */
function truncateRequestConfig(request, maxSize) {
  const full = truncateField(request, maxSize);
  if (!full?._truncated || !request || typeof request !== "object") return full;

  const { messages, tools, ...scalars } = request;
  return {
    ...scalars,
    messageCount: Array.isArray(messages) ? messages.length : undefined,
    toolCount: Array.isArray(tools) ? tools.length : undefined,
    _truncated: true,
    _originalSize: full._originalSize,
    _preview: full._preview,
  };
}

function requestThinking(body) {
  const payload = body?.body || body;
  const intent = extractThinking(payload) || extractThinking(payload?.params);
  if (intent?.mode === "auto" && !payload?.reasoning_effort && !payload?.reasoning?.effort) {
    if (payload?.thinking?.type === "enabled") return { mode: "enabled" };
    if (payload?.thinking?.type === "adaptive") return { mode: "adaptive" };
    if (payload?.enable_thinking === true) return { mode: "enabled" };
  }
  return intent;
}

export function getReasoningMetadata(detail) {
  return detail.reasoning || {
    request: requestThinking(detail.request),
    upstream: requestThinking(detail.providerRequest),
  };
}

async function flushToDatabase() {
  if (isFlushing) return;
  if (writeBuffer.length === 0) return;
  isFlushing = true;
  try {
    // Drain entire buffer (loop in case more pushed during await)
    while (writeBuffer.length > 0) {
      const items = writeBuffer.splice(0, writeBuffer.length);
      const db = await getAdapter();
      const config = await getObservabilityConfig();

      db.transaction(() => {
        for (const item of items) {
          if (!item.id) item.id = generateDetailId(item.model);
          if (!item.timestamp) item.timestamp = new Date().toISOString();
          if (item.request?.headers) item.request.headers = sanitizeHeaders(item.request.headers);

          const record = {
            id: item.id,
            provider: item.provider || null,
            model: item.model || null,
            // Route name the client requested — needed to price the row on read.
            publicModel: item.publicModel || undefined,
            connectionId: item.connectionId || null,
            timestamp: item.timestamp,
            status: item.status || null,
            latency: item.latency || {},
            tokens: item.tokens || {},
            // Preserve small thinking metadata even when payloads are truncated
            // or redacted by the account history endpoint.
            reasoning: getReasoningMetadata(item),
            cost: Number.isFinite(item.cost) ? item.cost : 0,
            request: truncateRequestConfig(item.request, config.maxJsonSize),
            providerRequest: truncateField(item.providerRequest, config.maxJsonSize),
            providerResponse: truncateField(item.providerResponse, config.maxJsonSize),
            response: truncateField(item.response, config.maxJsonSize),
            pxpipe: item.pxpipe || undefined,
          };

          // A streaming placeholder may reach this buffer after the same request's
          // completion record (it is queued once the pipe is already flowing), so it
          // must only ever create the row — never clobber real tokens/cost with zeros.
          const conflictClause = item.streamPlaceholder
            ? "ON CONFLICT(id) DO NOTHING"
            : "ON CONFLICT(id) DO UPDATE SET timestamp = excluded.timestamp, provider = excluded.provider, model = excluded.model, connectionId = excluded.connectionId, apiKey = excluded.apiKey, status = excluded.status, data = excluded.data";

          db.run(
            `INSERT INTO requestDetails(id, timestamp, provider, model, connectionId, apiKey, status, data) VALUES(?, ?, ?, ?, ?, ?, ?, ?) ${conflictClause}`,
            [record.id, record.timestamp, record.provider, record.model, record.connectionId, item.apiKey || null, record.status, stringifyJson(record)]
          );
        }

        const cnt = db.get(`SELECT COUNT(*) as c FROM requestDetails`);
        if (cnt && cnt.c > config.maxRecords) {
          db.run(
            `DELETE FROM requestDetails WHERE id IN (SELECT id FROM requestDetails ORDER BY timestamp ASC LIMIT ?)`,
            [cnt.c - config.maxRecords]
          );
        }
      });
    }
  } catch (e) {
    console.error("[requestDetailsRepo] Batch write failed:", e);
  } finally {
    isFlushing = false;
  }
}

export async function saveRequestDetail(detail) {
  const config = await getObservabilityConfig();
  if (!config.enabled) {return;}

  if (!Number.isFinite(detail.cost)) {
    detail.cost = await calculateRequestCost(detail.provider, detail.model, detail.tokens, detail.publicModel);
  }
  writeBuffer.push(detail);

  // Trigger immediate flush if batch threshold reached.
  // flushToDatabase() drains entire buffer in a loop, so all pushes during await are persisted.
  if (writeBuffer.length >= config.batchSize) {
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
    flushToDatabase().catch((e) => console.error("[requestDetailsRepo] flush err:", e));
  } else if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushToDatabase().catch(() => {});
    }, config.flushIntervalMs);
  }
}

function addApiKeyFilter(filter, conds, params, column = "apiKey") {
  if (!Object.prototype.hasOwnProperty.call(filter, "apiKeys")) return;
  const apiKeys = Array.isArray(filter.apiKeys) ? filter.apiKeys.filter(Boolean) : [];
  if (apiKeys.length === 0) {
    conds.push("1 = 0");
    return;
  }
  conds.push(`${column} IN (${apiKeys.map(() => "?").join(", ")})`);
  params.push(...apiKeys);
}

function attachApiKeyMeta(detail, row) {
  if (!detail) return detail;
  const safe = { ...detail };
  delete safe.apiKey;
  return {
    ...safe,
    apiKeyName: row.apiKeyName || (row.apiKey ? "Unknown key" : "No API key"),
    apiKeyId: row.apiKeyId || null,
  };
}

/**
 * `providerName` is the label a UI should show. `provider` stays the raw id so
 * filters, links and debug reports keep working on the stored value.
 */
function attachProviderName(detail, nodeNames) {
  if (!detail) return detail;
  return { ...detail, providerName: providerLabel(detail.provider, nodeNames) };
}

/** `{ [nodeId]: name }` for custom provider nodes; empty when unavailable. */
export async function loadProviderNodeNames() {
  try {
    const { getProviderNodes } = await import("./nodesRepo.js");
    const names = {};
    for (const node of await getProviderNodes()) {
      if (node?.id && node?.name) names[node.id] = node.name;
    }
    return names;
  } catch {
    return {};
  }
}

async function withRequestCost(detail) {
  if (!detail) return detail;
  const hasCost = Number.isFinite(detail.cost);
  const canPrice = detail.provider && detail.model && detail.tokens;
  if (hasCost && !canPrice) return detail;

  const breakdown = canPrice
    ? await calculateRequestCostBreakdown(detail.provider, detail.model, detail.tokens, detail.publicModel)
    : null;

  return {
    ...detail,
    reasoning: getReasoningMetadata(detail),
    cost: hasCost ? detail.cost : (breakdown ? breakdown.total : await calculateRequestCost(detail.provider, detail.model, detail.tokens, detail.publicModel)),
    costInput: breakdown?.input ?? null,
    costOutput: breakdown?.output ?? null,
  };
}

export async function getRequestDetails(filter = {}) {
  const db = await getAdapter();
  const conds = [];
  const params = [];

  if (filter.provider) { conds.push("rd.provider = ?"); params.push(filter.provider); }
  if (filter.model) { conds.push("rd.model = ?"); params.push(filter.model); }
  if (filter.connectionId) { conds.push("rd.connectionId = ?"); params.push(filter.connectionId); }
  if (filter.status) {
    // An outcome bucket ("error") matches every stored variant ("error_502");
    // anything else is still an exact match on the stored value.
    const bucket = statusBucketClause("rd.status", filter.status);
    if (bucket) conds.push(bucket);
    else { conds.push("rd.status = ?"); params.push(filter.status); }
  }
  if (filter.startDate) { conds.push("rd.timestamp >= ?"); params.push(new Date(filter.startDate).toISOString()); }
  if (filter.endDate) { conds.push("rd.timestamp <= ?"); params.push(new Date(filter.endDate).toISOString()); }
  addApiKeyFilter(filter, conds, params, "rd.apiKey");

  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const cntRow = db.get(`SELECT COUNT(*) as c FROM requestDetails rd ${where}`, params);
  const totalItems = cntRow ? cntRow.c : 0;

  const page = filter.page || 1;
  const pageSize = filter.pageSize || 50;
  const totalPages = Math.ceil(totalItems / pageSize);
  const offset = (page - 1) * pageSize;
  const rows = db.all(
    `SELECT rd.data AS data, rd.apiKey AS apiKey, ak.name AS apiKeyName, ak.id AS apiKeyId
       FROM requestDetails rd
       LEFT JOIN apiKeys ak ON ak.key = rd.apiKey
       ${where}
      ORDER BY rd.timestamp DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
  // One node lookup for the page, not one per row: custom providers are stored
  // by generated id, so the drawer needs their operator name to be readable.
  const nodeNames = await loadProviderNodeNames();
  const details = await Promise.all(rows.map(async (row) => (
    attachProviderName(attachApiKeyMeta(await withRequestCost(parseJson(row.data, {})), row), nodeNames)
  )));

  return {
    details,
    pagination: { page, pageSize, totalItems, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

export async function getDistinctProviders(filter = {}) {
  const db = await getAdapter();
  const conds = ["provider IS NOT NULL"];
  const params = [];
  addApiKeyFilter(filter, conds, params);
  const rows = db.all(
    `SELECT DISTINCT provider FROM requestDetails WHERE ${conds.join(" AND ")} ORDER BY provider ASC`,
    params,
  );
  return rows.map((r) => r.provider);
}

export async function getRequestDetailById(id) {
  const db = await getAdapter();
  const row = db.get(
    `SELECT rd.data AS data, rd.apiKey AS apiKey, ak.name AS apiKeyName, ak.id AS apiKeyId
       FROM requestDetails rd
       LEFT JOIN apiKeys ak ON ak.key = rd.apiKey
      WHERE rd.id = ?`,
    [id],
  );
  if (!row) return null;
  const nodeNames = await loadProviderNodeNames();
  return attachProviderName(
    attachApiKeyMeta(await withRequestCost(parseJson(row.data, null)), row),
    nodeNames,
  );
}

const _shutdownHandler = async () => {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  if (writeBuffer.length > 0) await flushToDatabase();
};

function ensureShutdownHandler() {
  process.off("beforeExit", _shutdownHandler);
  process.off("SIGINT", _shutdownHandler);
  process.off("SIGTERM", _shutdownHandler);
  process.off("exit", _shutdownHandler);

  process.on("beforeExit", _shutdownHandler);
  process.on("SIGINT", _shutdownHandler);
  process.on("SIGTERM", _shutdownHandler);
  process.on("exit", _shutdownHandler);
}

ensureShutdownHandler();
