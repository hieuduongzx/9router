/**
 * The request list behind a figure. An account's own list is on its page; Activity
 * keeps the buckets without one ("__local__", "__unassigned__").
 */
export function requestListUrl(system, period, { userId, ...filters } = {}) {
  const params = new URLSearchParams({ period, ...filters });
  if (!system) return `/dashboard/logs?${params}`;
  params.set("tab", "requests");
  if (userId && !userId.startsWith("__")) return `/admin/users/${encodeURIComponent(userId)}?${params}`;
  if (userId) params.set("userId", userId);
  return `/admin/activity?${params}`;
}

/** Every request in one stretch of time. Only the log pages take exact moments. */
export function timeRangeUrl(system, start, end) {
  const params = new URLSearchParams({ period: "custom", startDate: new Date(start).toISOString(), endDate: new Date(end).toISOString() });
  return system ? `/admin/activity?tab=requests&${params}` : `/dashboard/logs?${params}`;
}
