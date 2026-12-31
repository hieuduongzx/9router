"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils/cn";

/** What the number is. Fills the optional `bar`; matches the chart series colours. */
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

/** A light patch behind the tile, in the hue its metric has in the charts. */
const TINTS = {
  blue: "bg-tint-blue",
  orange: "bg-tint-orange",
  violet: "bg-tint-violet",
  teal: "bg-tint-teal",
  pink: "bg-tint-pink",
  green: "bg-tint-green",
};

/**
 * Period-over-period movement, printed beside the figure. The tone is
 * passed in rather than derived from the sign because "up" is not universally
 * good — more spend is not a win, so cost tiles pass `neutral` and keep the
 * text muted instead of green.
 */
export function Delta({ value, tone = "auto", className }) {
  if (!Number.isFinite(value)) return null;
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  let color = "text-muted-foreground";
  if (tone !== "neutral" && rounded > 0) color = "text-success";
  else if (tone !== "neutral" && rounded < 0) color = "text-destructive";
  return (
    <span
      className={cn(
        "shrink-0 text-sm font-semibold",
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
 * One figure in a `.tile-grid` strip: label, figure, qualifier, optional small
 * chart. `chip` only colours the `bar`; the label itself stays plain. `href`
 * makes the whole tile a link, so don't combine it with an interactive `action`.
 */
export default function StatTile({
  chip = "muted",
  tint,
  icon,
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
      <div className="flex min-h-5 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-muted-foreground">
          {icon}
          <span className={icon ? "min-w-0 text-balance" : "truncate"}>{label}</span>
        </span>
        <div className="flex shrink-0 items-center gap-1.5 empty:hidden">
          {meta ? <span className="text-xs text-muted-foreground">{meta}</span> : null}
          {action}
          {interactive ? (
            <ChevronRight
              aria-hidden
              className="size-4 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5 group-hover:text-foreground"
            />
          ) : null}
        </div>
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-display truncate text-2xl leading-8 text-foreground">{value}</span>
        {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
        {trend ?? <Delta value={delta} tone={deltaTone} />}
      </div>
      {Number.isFinite(bar?.value) ? (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
          <div
            className={cn("h-full rounded-full", CHIP_COLORS[bar.chip || chip] || CHIP_COLORS.muted)}
            style={{ width: `${Math.min(100, Math.max(0, bar.value * 100))}%` }}
          />
        </div>
      ) : null}
      {sub ? <div className="mt-1 text-sm text-muted-foreground sm:truncate">{sub}</div> : null}
      {chart ? <div className="mt-3 h-10 w-full">{chart}</div> : null}
    </>
  );

  const base = cn("relative flex min-w-0 flex-col p-4 sm:px-5", icon && "max-[360px]:px-3", TINTS[tint], className);

  if (interactive) {
    return (
      <Link
        href={href}
        className={cn(
          base,
          "group outline-none transition-[background-color,box-shadow] duration-150",
          tint ? "hover:shadow-[inset_0_-2px_0_var(--input)]" : "hover:bg-accent",
          "focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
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
  tint: PropTypes.oneOf(Object.keys(TINTS)),
  icon: PropTypes.node,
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
