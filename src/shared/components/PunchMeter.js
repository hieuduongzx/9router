"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";

/**
 * Remaining-credit meter, read like a cardphone card: a row of holes punched
 * from the left as the allowance is used. Use it wherever something runs out
 * (balance caps, key limits, provider quota), never for plain proportions.
 *
 * `used` is 0..1. Pass `tone="auto"` to turn the live holes to warning and then
 * destructive as the allowance runs low. On a coloured card pass `onCard`.
 */
export default function PunchMeter({ used = 0, cells = 20, tone = "auto", onCard = false, label, className }) {
  const safe = Math.min(1, Math.max(0, Number(used) || 0));
  // Any use at all punches one hole, and only a spent card shows every hole punched.
  const punched = safe === 0 ? 0 : safe >= 1 ? cells : Math.min(cells - 1, Math.max(1, Math.round(safe * cells)));
  let live = "bg-primary";
  if (tone === "auto" && safe >= 0.95) live = "bg-destructive";
  else if (tone === "auto" && safe >= 0.8) live = "bg-warning";
  if (onCard) live = "bg-current";

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe * 100)}
      aria-label={label || "Used"}
      className={cn("flex w-full items-center justify-between gap-[3px]", className)}
    >
      {Array.from({ length: cells }).map((_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            "aspect-square min-w-0 max-w-2.5 flex-1 rounded-full",
            index < punched ? (onCard ? "bg-current opacity-25" : "bg-input") : live,
          )}
        />
      ))}
    </div>
  );
}

PunchMeter.propTypes = {
  used: PropTypes.number,
  cells: PropTypes.number,
  tone: PropTypes.oneOf(["auto", "brand"]),
  onCard: PropTypes.bool,
  label: PropTypes.string,
  className: PropTypes.string,
};
