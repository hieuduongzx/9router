"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";

/**
 * How much of an allowance is used (balance caps, key limits, provider quota).
 * `used` is 0..1. With `tone="auto"` the fill turns to warning and then
 * destructive as the allowance runs low.
 */
export default function PunchMeter({ used = 0, tone = "auto", label, className }) {
  const safe = Math.min(1, Math.max(0, Number(used) || 0));
  let fill = "bg-primary";
  if (tone === "auto" && safe >= 0.95) fill = "bg-destructive";
  else if (tone === "auto" && safe >= 0.8) fill = "bg-warning";

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe * 100)}
      aria-label={label || "Used"}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}
    >
      {/* Any use at all stays visible as a sliver. */}
      <div className={cn("h-full rounded-full", fill)} style={{ width: safe === 0 ? 0 : `max(4px, ${safe * 100}%)` }} />
    </div>
  );
}

PunchMeter.propTypes = {
  used: PropTypes.number,
  tone: PropTypes.oneOf(["auto", "brand"]),
  label: PropTypes.string,
  className: PropTypes.string,
};
