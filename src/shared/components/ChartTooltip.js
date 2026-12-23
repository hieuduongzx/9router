"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";

/**
 * Shared Recharts tooltip body. Replaces the default boxed tooltip and its
 * per-chart inline `contentStyle` so every chart reads the same: popover
 * surface, hairline border, one small shadow, a label row, then aligned
 * swatch / name / value rows with mono tabular figures.
 *
 *   <Tooltip
 *     cursor={CHART_CURSOR_LINE}
 *     content={<ChartTooltip valueFormatter={(v, name) => …} />}
 *   />
 *
 * Recharts clones the element and injects `active`, `payload` and `label`.
 * `valueFormatter(value, name, entry)` formats each row; `labelFormatter`
 * formats the header; `hideZero` drops rows whose value is 0.
 */
export default function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter,
  labelFormatter,
  hideZero = false,
  footer,
  className,
}) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;

  const rows = payload.filter((entry) => {
    if (entry == null || entry.type === "none") return false;
    if (hideZero && !(Number(entry.value) > 0)) return false;
    return true;
  });
  if (rows.length === 0) return null;

  const heading = labelFormatter ? labelFormatter(label, payload) : label;

  return (
    <div
      className={cn(
        "min-w-40 max-w-72 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md",
        className,
      )}
    >
      {heading !== undefined && heading !== null && heading !== "" ? (
        <p className="mb-1.5 font-medium text-foreground">{heading}</p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {rows.map((entry, index) => {
          const name = entry.name ?? entry.dataKey;
          const color = entry.color || entry.stroke || entry.fill || entry.payload?.fill;
          const formatted = valueFormatter
            ? valueFormatter(entry.value, name, entry)
            : entry.value;
          return (
            <li key={`${name}-${index}`} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-[2px]"
                style={{ backgroundColor: color }}
              />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{name}</span>
              <span className="shrink-0 font-mono font-medium tabular-nums text-foreground">
                {formatted}
              </span>
            </li>
          );
        })}
      </ul>
      {footer ? <div className="mt-1.5 border-t border-border pt-1.5 text-muted-foreground">{footer}</div> : null}
    </div>
  );
}

ChartTooltip.propTypes = {
  active: PropTypes.bool,
  payload: PropTypes.array,
  label: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  valueFormatter: PropTypes.func,
  labelFormatter: PropTypes.func,
  hideZero: PropTypes.bool,
  footer: PropTypes.node,
  className: PropTypes.string,
};

/** Hairline vertical cursor for line/area charts; bars use `CHART_CURSOR`. */
export const CHART_CURSOR_LINE = { stroke: "var(--border)", strokeWidth: 1 };
