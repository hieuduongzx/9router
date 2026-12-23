/** Number formats shared by the usage, activity and request views. */
const COUNT = new Intl.NumberFormat("en-US");
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const MONEY_EXACT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});

export const formatCount = (value) => COUNT.format(Math.round(Number(value) || 0));

/** 9,412 stays readable in full; larger figures shorten to 1.4M. */
export function formatCompact(value) {
  const number = Number(value) || 0;
  return Math.abs(number) < 10000 ? COUNT.format(Math.round(number)) : COMPACT.format(number);
}

/** Totals. Sub-cent spend must not read as $0.00. */
export function formatMoney(value) {
  const amount = Number(value) || 0;
  if (amount > 0 && amount < 0.01) return "<$0.01";
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** One request. Always four decimals so a column of costs lines up. */
export function formatRequestCost(value) {
  return Number.isFinite(value) ? `$${value.toFixed(4)}` : "—";
}

export function formatExactMoney(value) {
  return Number.isFinite(value) ? MONEY_EXACT.format(value) : "—";
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined || ms === "") return "—";
  const value = Number(ms);
  if (!Number.isFinite(value)) return "—";
  if (value < 1000) return `${Math.round(value)} ms`;
  return `${(value / 1000).toFixed(value < 10000 ? 2 : 1)} s`;
}

export function formatPercent(part, total) {
  if (!(total > 0)) return "0%";
  const percent = (part / total) * 100;
  if (percent > 0 && percent < 0.1) return "<0.1%";
  return `${percent.toFixed(percent < 10 || (percent > 99 && percent < 100) ? 1 : 0)}%`;
}

export function formatDateTime(value, { seconds = false } = {}) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  });
}

export function formatAgo(value) {
  const time = new Date(value).getTime();
  if (!value || Number.isNaN(time)) return "—";
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
