"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils/cn";

/**
 * Data-role chips: pick by what the number *means*, never by which colour looks
 * nice. tokens=violet, requests=amber, cost/credit=green, failures=red,
 * healthy=green, neutral counts / latency=blue.
 */
const CHIP_COLORS = {
  tokens: "bg-[var(--chip-tokens)]",
  requests: "bg-[var(--chip-requests)]",
  cost: "bg-[var(--chip-cost)]",
  danger: "bg-[var(--chip-danger)]",
  info: "bg-[var(--chip-info)]",
  success: "bg-[var(--success)]",
  warning: "bg-[var(--warning)]",
  muted: "bg-muted-foreground",
};

/**
 * Period-over-period movement, rendered as a compact tinted badge. The tone is
 * passed in rather than derived from the sign because "up" is not universally
 * good — more spend is not a win, so cost tiles pass `neutral` and keep the
 * badge muted instead of green.
 */
export function Delta({ value, tone = "auto", className }) {
  if (!Number.isFinite(value)) return null;
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  let color = "border-border bg-muted text-muted-foreground";
  if (tone !== "neutral" && rounded > 0) color = "border-success/25 bg-success/10 text-success";
  else if (tone !== "neutral" && rounded < 0) color = "border-destructive/25 bg-destructive/10 text-destructive";
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-md border px-1.5 font-mono text-[11px] font-medium tabular-nums",
        color,
        className,
      )}
    >
      {rounded > 0 ? "+" : ""}
      {rounded}%
    </span>
  );
}

Delta.propTypes = {
  value: PropTypes.number,
  tone: PropTypes.oneOf(["auto", "neutral"]),
  className: PropTypes.string,
};

/**
 * One tile in a `.tile-grid` row.
 *
 * Slots: `action` is a control on the right of the label; `meta` is a small
 * timestamp/period string on the right of the label row; `sub` is a one-line
 * qualifier under the value; `chart` is a small sparkline or ring at the
 * bottom of the tile (caller-supplied node, so a tile can put a line, a bar, or
 * a ring without StatTile having to know about Recharts).
 *
 * `href` makes the whole tile a link with a hover tint and a chevron cue. Don't
 * combine it with an interactive `action` — a control nested inside a link is
 * invalid markup; put the control elsewhere.
 */
export default function StatTile({
  chip = "muted",
  label,
  value,
  unit,
  sub,
  meta,
  action,
  delta,
  deltaTone = "auto",
  trend,
  bar,
  chart,
  href,
  className,
}) {
  const interactive = Boolean(href);
  const body = (
    <>
      <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn("size-2 shrink-0 rounded-[2px]", CHIP_COLORS[chip] || CHIP_COLORS.muted)}
            aria-hidden
          />
          <span className="truncate text-xs font-medium leading-4 text-muted-foreground">{label}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {meta ? (
            <span className="text-[11px] font-medium text-muted-foreground">{meta}</span>
          ) : null}
          {action}
          {interactive ? (
            <ChevronRight
              aria-hidden
              className="size-3.5 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5 group-hover:text-foreground"
            />
          ) : null}
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="truncate font-mono text-2xl font-semibold leading-8 tracking-tight tabular-nums text-foreground">
          {value}
        </span>
        {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
        {trend ?? <Delta value={delta} tone={deltaTone} />}
      </div>
      {Number.isFinite(bar?.value) ? (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className={cn("h-full rounded-full", CHIP_COLORS[bar.chip || chip] || CHIP_COLORS.muted)}
            style={{ width: `${Math.min(100, Math.max(0, bar.value * 100))}%` }}
          />
        </div>
      ) : null}
      {sub ? (
        <div className="mt-1 truncate text-xs text-muted-foreground">{sub}</div>
      ) : null}
      {chart ? <div className="mt-3 h-10 w-full">{chart}</div> : null}
    </>
  );

  const base = cn("relative flex min-w-0 flex-col p-4 sm:p-5", className);

  if (interactive) {
    return (
      <Link
        href={href}
        className={cn(
          base,
          "group outline-none transition-colors duration-150 ease-snappy hover:bg-muted/50",
          "focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50",
        )}
      >
        {body}
      </Link>
    );
  }
  return <div className={base}>{body}</div>;
}

StatTile.propTypes = {
  chip: PropTypes.string,
  label: PropTypes.node,
  value: PropTypes.node,
  unit: PropTypes.node,
  sub: PropTypes.node,
  meta: PropTypes.node,
  action: PropTypes.node,
  delta: PropTypes.number,
  deltaTone: PropTypes.oneOf(["auto", "neutral"]),
  trend: PropTypes.node,
  bar: PropTypes.shape({ value: PropTypes.number, chip: PropTypes.string }),
  chart: PropTypes.node,
  href: PropTypes.string,
  className: PropTypes.string,
};
