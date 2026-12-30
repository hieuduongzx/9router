"use client";

import PropTypes from "prop-types";

import PunchMeter from "@/shared/components/PunchMeter";
import { Badge } from "@/shared/components/ui/badge";
import { KEY_LIMIT_RESETS, KEY_LIMIT_WARN_RATIO } from "@/shared/constants/apiKeys.js";
import { formatLimitAmount, isKeyExpired } from "@/shared/utils/keyLimits.js";
import { cn } from "@/shared/utils/cn";
import { daysUntil } from "../../components/format";

const EXPIRY_WARN_DAYS = 7;
const SHORT_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

/**
 * What a key can do right now, worst news first. `rank` orders keys by how
 * soon they need attention (lower is sooner).
 */
export function keyState(key) {
  const status = key.limitStatus;
  const denied = key.access?.restricted && !key.access.allow?.length;
  if (key.isActive === false) return { id: "paused", label: "Paused", variant: "secondary", rank: 6 };
  if (status?.expired || isKeyExpired(key)) return { id: "expired", label: "Expired", variant: "error", rank: 0 };
  if (status?.blocked) return { id: "blocked", label: "Limit reached", variant: "error", rank: 1 };
  if (denied) return { id: "denied", label: "No models allowed", variant: "warning", rank: 2 };
  if (status?.limit && status.ratio >= KEY_LIMIT_WARN_RATIO) {
    return { id: "near", label: "Near limit", variant: "warning", rank: 3 };
  }
  if (key.expiresAt && daysUntil(key.expiresAt) <= EXPIRY_WARN_DAYS) {
    return { id: "expiring", label: "Expires soon", variant: "warning", rank: 4 };
  }
  return { id: "active", label: "Active", variant: "success", rank: 5 };
}

export function KeyStateBadge({ state, className }) {
  return (
    <Badge variant={state.variant} className={cn("gap-1.5", className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {state.label}
    </Badge>
  );
}

/** Spend against the key's limit and when the count starts over. */
export function KeyLimitMeter({ status, className }) {
  const limit = status?.limit;
  if (!limit) return null;
  const reset = KEY_LIMIT_RESETS.find((option) => option.value === limit.reset);

  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-semibold">
          {formatLimitAmount(limit.type, status.used, { unit: false })}
          <span className="font-normal text-muted-foreground">
            {" "}<span>of</span> <span>{formatLimitAmount(limit.type, limit.value)}</span>
          </span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          {status.resetsAt ? (
            <><span>Resets</span> <span>{SHORT_DATE.format(new Date(status.resetsAt))}</span></>
          ) : (
            <span>{reset?.per || "in total"}</span>
          )}
        </span>
      </div>
      <PunchMeter used={status.ratio} label="Limit used" className="mt-1.5" />
    </div>
  );
}

const statusShape = PropTypes.shape({
  expired: PropTypes.bool,
  blocked: PropTypes.bool,
  expiresAt: PropTypes.string,
  limit: PropTypes.shape({ type: PropTypes.string, value: PropTypes.number, reset: PropTypes.string }),
  used: PropTypes.number,
  ratio: PropTypes.number,
  resetsAt: PropTypes.string,
});

KeyStateBadge.propTypes = {
  state: PropTypes.shape({ label: PropTypes.string, variant: PropTypes.string }).isRequired,
  className: PropTypes.string,
};
KeyLimitMeter.propTypes = { status: statusShape, className: PropTypes.string };
