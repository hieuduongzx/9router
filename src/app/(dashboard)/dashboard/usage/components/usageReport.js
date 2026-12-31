import { buildUsageGroups } from "@/shared/utils/usageGrouping";

/** Only this many models get their own shade in a split chart; the rest fold into Other. */
export const NAMED_SERIES = 4;

const DAY_MS = 86400000;

const EMPTY_TOTALS = {
  requests: 0,
  cost: 0,
  promptTokens: 0,
  completionTokens: 0,
  cachedTokens: 0,
  totalTokens: 0,
};

function sum(rows, field) {
  return rows.reduce((total, row) => total + (Number(row?.[field]) || 0), 0);
}

/** `byModel` is keyed "model (provider)" and `byApiKey` "keyId|model|provider"; both carry `rawModel`. */
function onlyModel(dataMap, model) {
  if (!model) return dataMap || {};
  return Object.fromEntries(Object.entries(dataMap || {}).filter(([, row]) => row.rawModel === model));
}

export function modelGroups(stats, sortBy, sortOrder) {
  const groups = buildUsageGroups(stats?.byModel, {}, sortBy === "name" ? "rawModel" : sortBy, sortOrder, "rawModel");
  return groups.map((group) => ({ id: group.groupKey, name: group.groupKey, ...group.summary }));
}

/** One row per key, including keys the period never touched. */
export function keyGroups(stats, keys, model, sortBy, sortOrder) {
  const groups = buildUsageGroups(onlyModel(stats?.byApiKey, model), {}, sortBy === "name" ? "keyName" : sortBy, sortOrder, "keyName");
  const rows = groups.map((group) => ({
    id: String(group.items[0]?.key || "").split("|")[0],
    name: group.items[0]?.keyName || group.groupKey,
    ...group.summary,
  }));
  const used = new Set(rows.map((row) => row.id));
  const unused = keys.filter((key) => !used.has(key.keyId)).map((key) => ({ id: key.keyId, name: key.keyName, ...EMPTY_TOTALS, lastUsed: null }));
  return [...rows, ...unused];
}

/** Totals of a stats payload, narrowed to one model when asked. */
export function statsTotals(stats, model) {
  if (!stats) return null;
  if (!model) {
    return {
      requests: stats.totalRequests || 0,
      cost: stats.totalCost || 0,
      promptTokens: stats.totalPromptTokens || 0,
      completionTokens: stats.totalCompletionTokens || 0,
      cachedTokens: stats.totalCachedTokens || 0,
      totalTokens: (stats.totalPromptTokens || 0) + (stats.totalCompletionTokens || 0),
      failed: stats.byStatus?.error || 0,
      rateLimited: stats.byStatus?.rate_limited || 0,
    };
  }
  const rows = Object.values(onlyModel(stats.byModel, model));
  const promptTokens = sum(rows, "promptTokens");
  const completionTokens = sum(rows, "completionTokens");
  return {
    requests: sum(rows, "requests"),
    cost: sum(rows, "cost"),
    promptTokens,
    completionTokens,
    cachedTokens: sum(rows, "cachedTokens"),
    totalTokens: promptTokens + completionTokens,
  };
}

function localMidnight(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/**
 * The usage API has no date-range parameter, but its "all" series is one point
 * per calendar day ending today, so a custom range is a slice counted back from
 * the last point. `from` / `to` are date-input values and both days are included.
 */
export function sliceDays(points, from, to, now = Date.now()) {
  if (!points.length) return [];
  const today = localMidnight(now);
  const daysAgo = (value, fallback) => {
    if (!value) return fallback;
    const time = new Date(`${value}T00:00:00`).getTime();
    return Number.isNaN(time) ? fallback : Math.round((today - time) / DAY_MS);
  };
  const last = points.length - 1;
  const start = Math.max(0, last - daysAgo(from, last));
  const end = Math.min(last, last - daysAgo(to, 0));
  return end < start ? [] : points.slice(start, end + 1);
}

/** Per-model rows of a day series. The API names five models; the others arrive as "Other". */
export function seriesGroups(points, series) {
  return series
    .map((item) => ({
      id: item.id,
      name: item.id === "other" ? "Other models" : item.name,
      isOther: item.id === "other",
      requests: sum(points, `r_${item.id}`),
      totalTokens: sum(points, `t_${item.id}`),
      cost: sum(points, `c_${item.id}`),
    }))
    .filter((row) => row.requests > 0);
}

export function seriesTotals(points, series, model) {
  if (model) {
    if (!series.some((item) => item.id === model)) return null;
    return { requests: sum(points, `r_${model}`), cost: sum(points, `c_${model}`), totalTokens: sum(points, `t_${model}`) };
  }
  return {
    requests: sum(points, "requests"),
    cost: sum(points, "cost"),
    promptTokens: sum(points, "promptTokens"),
    completionTokens: sum(points, "completionTokens"),
    totalTokens: sum(points, "tokens"),
  };
}

export function sortRows(rows, sortBy, sortOrder) {
  const direction = sortOrder === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    // "Other" is a remainder, not a contender, so it always closes the list.
    if (a.isOther !== b.isOther) return a.isOther ? 1 : -1;
    const left = a[sortBy] ?? 0;
    const right = b[sortBy] ?? 0;
    return (typeof left === "string" ? left.localeCompare(right) : left - right) * direction;
  });
}

/**
 * Folds a chart payload to at most NAMED_SERIES models plus Other. `ranking`
 * fixes which models are named and in what order, so filtering by key does not
 * hand a model's shade to a different one.
 */
export function foldSeries(points, series, ranking = []) {
  const present = series.filter((item) => item.id !== "other");
  const rank = (id) => {
    const index = ranking.indexOf(id);
    return index === -1 ? ranking.length : index;
  };
  const named = [...present].sort((a, b) => rank(a.id) - rank(b.id)).slice(0, NAMED_SERIES);
  const namedIds = new Set(named.map((item) => item.id));
  const folded = series.filter((item) => !namedIds.has(item.id));
  if (!folded.length) return { points, series: named };
  return {
    series: [...named, { id: "other", name: "Other" }],
    points: points.map((point) => {
      const next = { ...point };
      for (const prefix of ["r_", "t_", "c_"]) {
        next[`${prefix}other`] = folded.reduce((total, item) => total + (Number(point[`${prefix}${item.id}`]) || 0), 0);
      }
      return next;
    }),
  };
}
