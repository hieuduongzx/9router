import { normalizeUsageStatus } from "./statusBuckets.js";

const HOUR = 3_600_000;
const WEEKLY = new Set(["3d", "7d", "14d", "30d", "60d", "all"]);

// The dashboard sends its current UTC offset. Only aggregate counters cross
// the wire, at most 7 × 24 cells regardless of how much history is retained.
// Rolling windows count from their start, so every bar is one stretch of time:
// by clock hour, a 24-hour window would add the current hour to yesterday's.
export function createActivity(period, offset, cutoff) {
  const weekly = WEEKLY.has(period);
  const minutes = { "5m": 1, "15m": 1, "1h": 5, "6h": 30, "12h": 30 }[period] || 60;
  const byClock = weekly || period === "today";
  const length = weekly ? 168 : { "5m": 5, "15m": 15, "1h": 12, "6h": 12 }[period] || 24;
  return {
    offset, weekly, minutes,
    start: byClock ? null : Date.parse(cutoff),
    buckets: Array.from({ length }, () => ({ requests: 0, failed: 0, images: 0 })),
  };
}

// Return the same image flag for the flow diagram, so it always agrees
// with the hour grid even when a generation used a legacy route name.
export function addActivity(activity, row, image) {
  const time = Date.parse(row.timestamp);
  if (!Number.isFinite(time)) return false;
  const hour = Math.floor((time + activity.offset * 60_000) / HOUR);
  // 1970-01-01 was Thursday. Offset from Monday for multi-day windows.
  const slot = activity.start != null
    ? Math.min(activity.buckets.length - 1, Math.floor((time - activity.start) / (activity.minutes * 60_000)))
    : activity.weekly ? (hour + 3 * 24) % 168 : hour % 24;
  const bucket = activity.buckets[slot];
  if (!bucket) return false;
  bucket.requests++;
  const status = normalizeUsageStatus(row.status);
  if (status === "error" || status === "rate_limited") bucket.failed++;
  const generated = image && status === "success";
  if (generated) bucket.images++;
  return generated;
}
