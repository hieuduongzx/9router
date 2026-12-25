import { getAdapter } from "../driver.js";
import { parseJson } from "../helpers/jsonCol.js";
import { createRouteNamer } from "../helpers/routeNames.js";
import { normalizeUsageStatus, statusBucketClause, toIsoOrNull } from "../helpers/statusBuckets.js";
import { chargedUsd } from "../../../shared/utils/usageCharge.js";
import { providerLabel } from "../../../shared/utils/providerLabel.js";
import { getReasoningMetadata, loadProviderNodeNames } from "./requestDetailsRepo.js";
import { calculateRequestCostBreakdown } from "./usageRepo.js";

/** Rows saved before `meta.detailId` existed are paired with a detail this close in time. */
const DETAIL_MATCH_MS = 60_000;
const PUBLIC_MODEL = "CASE WHEN json_valid(uh.meta) THEN json_extract(uh.meta, '$.publicModel') END";
const marks = (values) => values.map(() => "?").join(", ");
const callKey = (row) => [row.provider || "", row.model || "", row.connectionId || "", row.apiKey || ""].join("\u001f");

/** `{ [usage row id]: detail }`. Details are capped server-wide, so most old rows have none. */
function loadDetails(db, rows, apiKeys) {
  const wanted = new Map();
  const unlinked = [];
  for (const row of rows) {
    if (row.meta.detailId) wanted.set(row.id, row.meta.detailId);
    else unlinked.push(row);
  }

  if (unlinked.length) {
    const times = unlinked.map((row) => new Date(row.timestamp).getTime());
    const candidates = db.all(
      `SELECT id, timestamp, provider, model, connectionId, apiKey FROM requestDetails
        WHERE apiKey IN (${marks(apiKeys)}) AND timestamp >= ? AND timestamp <= ?`,
      [
        ...apiKeys,
        new Date(Math.min(...times) - DETAIL_MATCH_MS).toISOString(),
        new Date(Math.max(...times) + DETAIL_MATCH_MS).toISOString(),
      ],
    );
    const byCall = new Map();
    for (const candidate of candidates) {
      const list = byCall.get(callKey(candidate));
      if (list) list.push(candidate);
      else byCall.set(callKey(candidate), [candidate]);
    }
    const taken = new Set(wanted.values());
    for (const row of unlinked) {
      const time = new Date(row.timestamp).getTime();
      let nearest = null;
      let distance = DETAIL_MATCH_MS + 1;
      for (const candidate of byCall.get(callKey(row)) || []) {
        const delta = Math.abs(new Date(candidate.timestamp).getTime() - time);
        if (delta < distance && !taken.has(candidate.id)) {
          nearest = candidate;
          distance = delta;
        }
      }
      if (!nearest) continue;
      taken.add(nearest.id);
      wanted.set(row.id, nearest.id);
    }
  }

  if (!wanted.size) return {};
  const ids = [...wanted.values()];
  const data = new Map(
    db.all(`SELECT id, data FROM requestDetails WHERE id IN (${marks(ids)})`, ids)
      .map((row) => [row.id, { ...parseJson(row.data, {}), id: row.id }]),
  );
  return Object.fromEntries([...wanted].map(([rowId, detailId]) => [rowId, data.get(detailId)]));
}

/** Input and output cost, unless prices changed since the call and the parts no longer fit the total. */
async function costSplit(row, tokens) {
  const split = await calculateRequestCostBreakdown(row.provider, row.model, tokens, row.meta.publicModel || null);
  const fits = split && Math.abs(split.total - row.cost) <= Math.max(1e-9, row.cost * 0.01);
  return { costInput: fits ? split.input : null, costOutput: fits ? split.output : null };
}

/**
 * One page of an account's calls, newest first.
 *
 * Read from `usageHistory`, the same rows its totals and charges come from, so the
 * list is complete. `requestDetails` keeps only the last few hundred calls of the
 * whole server and adds timing where it still has the call. Prompts and replies are
 * never returned.
 *
 * With `accountView` a row holds only what the account may see: the route it called,
 * the charge as its cost, and the status code of a failure. Without it (an
 * administrator looking at an account) the provider, the connection and the
 * upstream message are included.
 *
 * @param {object} filter
 * @param {string[]} filter.apiKeys the account's keys; empty returns nothing
 */
export async function getAccountRequests({
  apiKeys = [],
  page = 1,
  pageSize = 20,
  model,
  provider,
  connectionId,
  status,
  startDate,
  endDate,
  accountView = true,
} = {}) {
  const keys = apiKeys.filter(Boolean);
  const pageOf = (totalItems) => {
    const totalPages = Math.ceil(totalItems / pageSize);
    return { page, pageSize, totalItems, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
  };
  if (!keys.length) return { details: [], pagination: pageOf(0) };

  const db = await getAdapter();
  const routeName = await createRouteNamer();
  const conds = [`uh.apiKey IN (${marks(keys)})`];
  const params = [...keys];
  const start = toIsoOrNull(startDate);
  const end = toIsoOrNull(endDate);
  if (start) { conds.push("uh.timestamp >= ?"); params.push(start); }
  if (end) { conds.push("uh.timestamp <= ?"); params.push(end); }

  if (model && accountView) {
    // The filter names a route; rows without a stored name are found through its upstream models.
    const upstream = db.all(`SELECT DISTINCT model FROM usageHistory uh WHERE uh.apiKey IN (${marks(keys)})`, keys)
      .map((row) => row.model)
      .filter((stored) => stored && routeName({ model: stored }) === model);
    conds.push(`(${PUBLIC_MODEL} = ?${upstream.length ? ` OR (${PUBLIC_MODEL} IS NULL AND uh.model IN (${marks(upstream)}))` : ""})`);
    params.push(model, ...upstream);
  } else if (model) {
    conds.push("uh.model = ?");
    params.push(model);
  }
  if (!accountView && provider) { conds.push("uh.provider = ?"); params.push(provider); }
  if (!accountView && connectionId) { conds.push("uh.connectionId = ?"); params.push(connectionId); }
  if (status) {
    const bucket = statusBucketClause("uh.status", status);
    if (bucket) conds.push(bucket);
    else { conds.push("uh.status = ?"); params.push(status); }
  }
  const where = `WHERE ${conds.join(" AND ")}`;

  const totalItems = db.get(`SELECT COUNT(*) AS total FROM usageHistory uh ${where}`, params)?.total || 0;
  const rows = db.all(
    `SELECT uh.id, uh.timestamp, uh.provider, uh.model, uh.connectionId, uh.apiKey, uh.promptTokens,
            uh.completionTokens, uh.cost, uh.status, uh.tokens, uh.meta, ak.name AS apiKeyName, ak.id AS apiKeyId
       FROM usageHistory uh
       LEFT JOIN apiKeys ak ON ak.key = uh.apiKey
       ${where}
      ORDER BY uh.timestamp DESC, uh.id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  ).map((row) => ({ ...row, cost: Number(row.cost) || 0, meta: parseJson(row.meta, null) || {} }));

  const detailOf = rows.length ? loadDetails(db, rows, keys) : {};
  const nodeNames = accountView ? {} : await loadProviderNodeNames();

  const details = await Promise.all(rows.map(async (row) => {
    const detail = detailOf[row.id];
    const stored = parseJson(row.tokens, null) || {};
    const tokens = Object.keys(stored).length
      ? stored
      : { prompt_tokens: row.promptTokens || 0, completion_tokens: row.completionTokens || 0 };
    const failed = normalizeUsageStatus(row.status) !== "success";
    const charge = chargedUsd(row.cost);
    const shown = {
      id: detail?.id || `call-${row.id}`,
      timestamp: row.timestamp,
      model: accountView ? routeName(row) : row.model,
      // Older rows say "ok" where newer ones say "success".
      status: failed ? row.status : "success",
      tokens,
      latency: detail?.latency || {},
      // null when the server no longer has the call, which is not the same as "not set".
      reasoning: detail ? getReasoningMetadata(detail) : null,
      cost: accountView ? charge : row.cost,
      listedCost: row.cost,
      charge,
      ...(await costSplit(row, tokens)),
      apiKeyName: row.apiKeyName || "Unknown key",
      apiKeyId: row.apiKeyId || null,
      request: { redacted: true, ...(typeof detail?.request?.stream === "boolean" ? { stream: detail.request.stream } : {}) },
      response: { redacted: true, ...(failed && row.meta.statusCode ? { status: row.meta.statusCode } : {}) },
    };
    if (accountView) return shown;
    return {
      ...shown,
      publicModel: row.meta.publicModel || detail?.publicModel || routeName(row),
      provider: row.provider,
      providerName: providerLabel(row.provider, nodeNames),
      connectionId: row.connectionId,
      pxpipe: detail?.pxpipe,
      response: { ...shown.response, ...(failed && row.meta.message ? { error: row.meta.message } : {}) },
    };
  }));

  return { details, pagination: pageOf(totalItems) };
}

/** What an account's keys took from its balance since `start`, in USD. */
export async function getAccountCharges(apiKeys, start) {
  const keys = (apiKeys || []).filter(Boolean);
  if (!keys.length) return 0;
  const db = await getAdapter();
  return db.all(
    `SELECT cost FROM usageHistory WHERE cost > 0 AND apiKey IN (${marks(keys)}) AND timestamp >= ?`,
    [...keys, start.toISOString()],
  ).reduce((sum, row) => sum + chargedUsd(row.cost), 0);
}
