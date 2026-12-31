import { getAdapter } from "../driver.js";
import { parseJson } from "../helpers/jsonCol.js";
import { normalizeUsageStatus } from "../helpers/statusBuckets.js";
import { providerLabel } from "../../../shared/utils/providerLabel.js";
import { loadProviderNodeNames } from "./requestDetailsRepo.js";
import { CHART_BUCKET_CONFIG, getPeriodCutoffIso, percentileSorted } from "./usageRepo.js";

/** Requests that no account owns. Same ids and names as `getUsageStats().byUser`. */
const OWNERLESS = { __local__: "Local / system", __unassigned__: "Unassigned key" };

const DAY_MS = 86400000;
const KEY_JOIN = (table) => `LEFT JOIN apiKeys ak ON ak.key = ${table}.apiKey LEFT JOIN users u ON u.id = ak.ownerUserId`;

const matches = (column, value) => (value
  ? { clause: `${column} = ?`, params: [value] }
  : { clause: `(${column} IS NULL OR ${column} = '')`, params: [] });

/** Predicate for one account, provider or provider + model; `table` is a usageHistory or requestDetails alias. */
function subjectClause(table, { type, id, provider }) {
  if (type === "provider") return matches(`${table}.provider`, id);
  if (type === "model") {
    const model = matches(`${table}.model`, id);
    const owner = matches(`${table}.provider`, provider);
    return { clause: `${model.clause} AND ${owner.clause}`, params: [...model.params, ...owner.params] };
  }
  if (id === "__local__") return matches(`${table}.apiKey`, "");
  if (id === "__unassigned__") return { clause: `u.id IS NULL AND ${table}.apiKey IS NOT NULL AND ${table}.apiKey <> ''`, params: [] };
  return { clause: "u.id = ?", params: [id] };
}

const emptyTotals = () => ({ requests: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, cost: 0 });

function addRow(target, row) {
  target.requests += 1;
  target.promptTokens += row.promptTokens;
  target.completionTokens += row.completionTokens;
  target.cachedTokens += row.cachedTokens;
  target.cost += row.cost;
}

function addToGroup(groups, key, meta, row) {
  let group = groups.get(key);
  if (!group) groups.set(key, group = { ...meta, ...emptyTotals() });
  addRow(group, row);
}

const localMidnight = (time) => {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date;
};

const hourLabel = (time) => new Date(time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
const dayLabel = (time) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * Starts at the same moment the totals do, so the points always add up to them.
 * Day-long buckets follow the calendar; the first one may be a partial day.
 */
function buildTrend(rows, period, startTime, now) {
  if (rows.length === 0) return [];
  const config = CHART_BUCKET_CONFIG[period];
  const daily = period === "all" || config?.bucketMs >= DAY_MS;
  const starts = [];
  let indexOf;
  if (daily) {
    const first = localMidnight(startTime ?? new Date(rows[0].timestamp).getTime());
    for (const day = new Date(first); day.getTime() <= now; day.setDate(day.getDate() + 1)) starts.push(day.getTime());
    // Rounded, because a day is 23 or 25 hours long when the clock changes.
    indexOf = (time) => Math.round((localMidnight(time) - first) / DAY_MS);
  } else {
    // "today" runs by the hour and stops at the current one instead of drawing the rest as zero.
    const bucketMs = config?.bucketMs ?? 3600000;
    const bucketCount = config?.bucketCount ?? Math.floor((now - startTime) / bucketMs) + 1;
    for (let i = 0; i < bucketCount; i += 1) starts.push(startTime + i * bucketMs);
    indexOf = (time) => Math.floor((time - startTime) / bucketMs);
  }
  const label = daily ? dayLabel : hourLabel;
  const points = starts.map((start) => ({ label: label(start), requests: 0, tokens: 0, cost: 0, promptTokens: 0, completionTokens: 0 }));
  for (const row of rows) {
    const point = points[Math.max(0, Math.min(points.length - 1, indexOf(new Date(row.timestamp).getTime())))];
    if (!point) continue;
    point.requests += 1;
    point.cost += row.cost;
    point.promptTokens += row.promptTokens;
    point.completionTokens += row.completionTokens;
    point.tokens += row.promptTokens + row.completionTokens;
  }
  return points;
}

/**
 * Everything one row of the system rankings stands for: totals, share of all traffic,
 * a trend, and who or what made it up. Reads the same table, window and token fields as
 * `getUsageStats(period, { forceHistory: true })`, so both show the same figures. The
 * `providers` of a model are all that served the same model id, for comparison.
 *
 * The result names API keys by id and name. A key's secret is never read into it.
 *
 * @param {object} subject
 * @param {"user"|"model"|"provider"} subject.type
 * @param {string} subject.id account id (or "__local__" / "__unassigned__"), model id, or provider id.
 *   An empty model or provider selects the requests that recorded none.
 * @param {string} [subject.provider] provider id of a model; one model can exist under several
 * @param {string} [period]
 * @returns {Promise<object|null>} null when the account does not exist
 */
export async function getUsageBreakdown({ type, id, provider = "" }, period = "24h") {
  const db = await getAdapter();
  const now = Date.now();
  const cutoff = getPeriodCutoffIso(period);
  const nodeNames = await loadProviderNodeNames();
  const providerName = (value) => providerLabel(value, nodeNames);

  let subject;
  if (type === "user") {
    const user = Object.hasOwn(OWNERLESS, id) ? { username: OWNERLESS[id], email: "" } : db.get(`SELECT username, email FROM users WHERE id = ?`, [id]);
    if (!user) return null;
    subject = { type, id, name: user.username, email: user.email || "" };
  } else if (type === "model") {
    subject = { type, id, name: id || "Unknown", provider, providerName: providerName(provider) };
  } else {
    subject = { type, id, name: providerName(id) };
  }

  const usage = subjectClause("uh", { type, id, provider });
  const stored = db.all(
    `SELECT uh.timestamp, uh.provider, uh.model, uh.promptTokens, uh.completionTokens, uh.cost, uh.status, uh.tokens,
            ak.id AS keyId, ak.name AS keyName,
            CASE WHEN length(uh.apiKey) > 12 THEN substr(uh.apiKey, -4) ELSE '' END AS keyTail,
            CASE WHEN uh.apiKey IS NULL OR uh.apiKey = '' THEN 0 ELSE 1 END AS hasKey,
            u.id AS userId, u.username
       FROM usageHistory uh ${KEY_JOIN("uh")}
      WHERE ${usage.clause}${cutoff ? " AND uh.timestamp >= ?" : ""}
      ORDER BY uh.timestamp`,
    cutoff ? [...usage.params, cutoff] : usage.params,
  );

  const totals = emptyTotals();
  const byStatus = { success: 0, error: 0, rate_limited: 0, other: 0 };
  const users = new Map();
  const models = new Map();
  const providers = new Map();
  const keys = new Map();
  const rows = stored.map((entry) => {
    const tokens = parseJson(entry.tokens, {}) || {};
    // The account ranking sums the columns; the model and provider ones prefer the token record.
    const recorded = type === "user" ? {} : tokens;
    return {
      ...entry,
      cost: Number(entry.cost) || 0,
      promptTokens: Number(recorded.prompt_tokens || recorded.input_tokens || entry.promptTokens) || 0,
      completionTokens: Number(recorded.completion_tokens || recorded.output_tokens || entry.completionTokens) || 0,
      cachedTokens: Number(tokens.cached_tokens || tokens.cache_read_input_tokens) || 0,
    };
  });

  for (const row of rows) {
    addRow(totals, row);
    byStatus[normalizeUsageStatus(row.status)] += 1;
    const providerId = row.provider || "";
    if (type === "user") addToGroup(providers, providerId, { id: providerId, name: providerName(providerId) }, row);
    if (type !== "model") {
      const model = row.model || "";
      addToGroup(models, JSON.stringify([providerId, model]), { id: model, name: model || "Unknown", provider: providerId, providerName: providerName(providerId) }, row);
    }
    if (type === "user") {
      if (row.keyId) addToGroup(keys, row.keyId, { id: row.keyId, name: row.keyName || "" }, row);
      // The key itself is gone; its last characters are what the owner can still recognise.
      else if (row.hasKey) addToGroup(keys, `deleted:${row.keyTail}`, { id: null, name: "", deleted: true, tail: row.keyTail }, row);
    } else {
      const userId = row.userId || (row.hasKey ? "__unassigned__" : "__local__");
      addToGroup(users, userId, { id: userId, name: row.username || OWNERLESS[userId] }, row);
    }
  }

  const tokenSum = (names, column) => (type === "user"
    ? `COALESCE(SUM(uh.${column}), 0)`
    : `COALESCE(SUM(CASE WHEN json_valid(uh.tokens) THEN COALESCE(${names.map((name) => `NULLIF(json_extract(uh.tokens, '$.${name}'), 0)`).join(", ")}, uh.${column}) ELSE uh.${column} END), 0)`);
  const sums = `COUNT(*) AS requests, COALESCE(SUM(uh.cost), 0) AS cost,
            ${tokenSum(["prompt_tokens", "input_tokens"], "promptTokens")} AS promptTokens,
            ${tokenSum(["completion_tokens", "output_tokens"], "completionTokens")} AS completionTokens`;
  const system = db.get(`SELECT ${sums} FROM usageHistory uh${cutoff ? " WHERE uh.timestamp >= ?" : ""}`, cutoff ? [cutoff] : []) || emptyTotals();

  if (type === "model") {
    // The subject is this model on one provider, so its own rows would list only that one.
    // Listing everyone who served the same model id is what makes the two comparable.
    const same = matches("uh.model", id);
    for (const row of db.all(
      `SELECT COALESCE(uh.provider, '') AS id, ${sums} FROM usageHistory uh
        WHERE ${same.clause}${cutoff ? " AND uh.timestamp >= ?" : ""} GROUP BY COALESCE(uh.provider, '')`,
      cutoff ? [...same.params, cutoff] : same.params,
    )) providers.set(row.id, { ...row, name: providerName(row.id) });
  }

  const detail = subjectClause("rd", { type, id, provider });
  const latency = db.all(
    `SELECT CASE WHEN json_valid(rd.data) THEN CAST(json_extract(rd.data, '$.latency.total') AS REAL) END AS totalMs
       FROM requestDetails rd ${type === "user" ? KEY_JOIN("rd") : ""}
      WHERE ${detail.clause}${cutoff ? " AND rd.timestamp >= ?" : ""}`,
    cutoff ? [...detail.params, cutoff] : detail.params,
  ).map((row) => Number(row.totalMs)).filter((ms) => Number.isFinite(ms) && ms > 0).sort((a, b) => a - b);

  const list = (groups) => [...groups.values()].sort((a, b) => b.cost - a.cost || b.requests - a.requests);
  return {
    subject,
    period,
    totals: { ...totals, lastUsed: rows.at(-1)?.timestamp || null },
    byStatus,
    latency: { count: latency.length, p50: percentileSorted(latency, 0.5), p95: percentileSorted(latency, 0.95) },
    system: { requests: system.requests, tokens: system.promptTokens + system.completionTokens, cost: system.cost },
    points: buildTrend(rows, period, cutoff ? new Date(cutoff).getTime() : null, now),
    ...(type === "user"
      ? { models: list(models), providers: list(providers), keys: list(keys) }
      : { users: list(users), ...(type === "model" ? { providers: list(providers) } : { models: list(models) }) }),
  };
}
