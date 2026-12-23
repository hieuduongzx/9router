const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const plain = new Intl.NumberFormat("en-US");

export const formatCompact = (value) => compact.format(Number(value) || 0);
export const formatExact = (value) => plain.format(Number(value) || 0);

export function formatCurrency(value) {
  const amount = Number(value) || 0;
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: amount > 0 && amount < 0.01 ? 4 : 2 })}`;
}

export function formatPercent(value) {
  if (!Number.isFinite(value) || value <= 0) return "0%";
  if (value < 0.1) return "<0.1%";
  // Never round 99.9 up to a clean 100 while something failed.
  if (value > 99 && value < 100) return `${(Math.floor(value * 10) / 10).toFixed(1)}%`;
  return `${value.toFixed(value >= 9.95 ? 0 : 1)}%`;
}

export function formatLatency(value) {
  if (!Number.isFinite(value)) return "—";
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
}

/** The three ways every number on this page can be read. */
export const METRICS = [
  { value: "cost", label: "Spend", format: formatCurrency },
  { value: "requests", label: "Requests", format: formatExact },
  { value: "tokens", label: "Tokens", format: formatCompact },
];

export const METRIC_BY_VALUE = Object.fromEntries(METRICS.map((metric) => [metric.value, metric]));
