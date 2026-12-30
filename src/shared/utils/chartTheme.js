/**
 * Shared, theme-aware chart constants for the dashboard.
 *
 * Colors read the CSS custom properties from globals.css so charts follow
 * light/dark mode instead of hard-coding hex values that wash out (or vanish)
 * against one of the two grounds. Chrome matches the card/popover primitives:
 * rounded, hairline, one small shadow.
 */

/** Reuse metric colours across overview charts, usage reports and tables. */
export const CHART_LINE = "var(--chart-line)";
export const CHART_BAR = "var(--chart-bar)";

export const CHART_COLORS = {
  tokens: "var(--chip-tokens)",
  requests: "var(--chip-requests)",
  cost: "var(--chip-cost)",
  images: "var(--chip-images)",
  failed: "var(--chart-error)",
  succeeded: "var(--chart-success)",
  limited: "var(--chart-limit)",
  danger: "var(--chip-danger)",
  info: "var(--chip-info)",
  input: "var(--chip-tokens)",
  output: "var(--chart-4)",
  muted: "var(--muted-foreground)",
};

/** Categorical ramp for by-model / by-provider breakdowns (max 5 + Other). */
export const CHART_RAMP = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export const CHART_OTHER = "var(--muted-foreground)";

/** Use the same tint for a bar and its legend. Thin lines keep the original ink. */
export function chartFill(color) {
  return `color-mix(in oklab, ${color} var(--chart-fill-strength), white)`;
}

/** Series stroke for single-metric trend lines. */
export const TREND_STROKE = CHART_LINE;

export const CHART_TICK = {
  fill: "var(--muted-foreground)",
  fontSize: 11,
  fontFamily: "var(--font-sans)",
};

export const CHART_GRID = {
  stroke: "var(--border)",
  strokeOpacity: 1,
};

export const CHART_TOOLTIP_STYLE = {
  background: "var(--popover)",
  backgroundColor: "var(--popover)",
  borderRadius: "var(--radius)",
  color: "var(--popover-foreground)",
  fontSize: 12,
  fontFamily: "var(--font-sans)",
  boxShadow: "var(--float)",
};

export const CHART_TOOLTIP_LABEL = {
  color: "var(--popover-foreground)",
  fontFamily: "var(--font-sans)",
  fontWeight: 500,
};

export const CHART_CURSOR = { fill: "var(--muted)", opacity: 0.6 };
