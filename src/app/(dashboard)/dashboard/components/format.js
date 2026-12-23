/** Number, money, time and key formatting shared by the account holder's pages. */

const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SMALL_MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const COUNT = new Intl.NumberFormat("en-US");
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const DATE_TIME = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Under a cent keeps four decimals, so a real charge never reads as $0.00. */
export function formatUsd(value) {
  const amount = Number(value) || 0;
  return (amount !== 0 && Math.abs(amount) < 0.01 ? SMALL_MONEY : MONEY).format(amount);
}

export const formatCents = (cents) => MONEY.format((Number(cents) || 0) / 100);
export const formatCount = (value) => COUNT.format(Number(value) || 0);
export const formatCompact = (value) => COMPACT.format(Number(value) || 0);

function toDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
  const date = toDate(value);
  return date ? DATE.format(date) : "—";
}

export function formatDateTime(value) {
  const date = toDate(value);
  return date ? DATE_TIME.format(date) : "—";
}

/** Age as "now", "5m", "3h", "2d"; older than a month prints the date. */
export function formatAge(value, now = Date.now()) {
  const date = toDate(value);
  if (!date) return "—";
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  const days = Math.floor(minutes / (24 * 60));
  return days <= 30 ? `${days}d` : DATE.format(date);
}

/** Whole days until `value`, rounded up; null when there is no date. */
export function daysUntil(value, now = Date.now()) {
  const date = toDate(value);
  return date ? Math.ceil((date.getTime() - now) / DAY_MS) : null;
}

/** First six and last four characters; the middle of a live key is never painted. */
export function maskKey(key) {
  if (typeof key !== "string" || key.length <= 10) return key ? "••••••••" : "";
  return `${key.slice(0, 6)}${"•".repeat(8)}${key.slice(-4)}`;
}

export async function fetchJson(path, options) {
  const response = await fetch(path, { cache: "no-store", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
