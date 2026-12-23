"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { ExternalLink } from "lucide-react";

import PunchMeter from "@/shared/components/PunchMeter";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";
import { LOW_REMAINING, describeReset, formatResetMoment, limitKind, limitRemaining } from "./accounts";
import { DEPLETED_QUOTA_THRESHOLD, getQuotaVisibilityKey } from "./utils";

const FOLDED = 5;

const figure = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

function usedLabel(quota, kind) {
  const unit = quota.unit ? ` ${quota.unit}` : "";
  if (kind === "balance") return `${Number(quota.total || 0).toFixed(2)} ${quota.currency || ""}`.trim();
  if (kind === "measured" && quota.total > 0) return `${figure(quota.used)} / ${figure(quota.total)}${unit}`;
  return `${figure(quota.used)}${unit}`;
}

function ResetCell({ quota, className }) {
  if (!quota.resetAt && !quota.neverExpires && !quota.emptyMessage && quota.detailUrl) {
    return (
      <a
        href={quota.detailUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("inline-flex items-center gap-1 rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60", className)}
      >
        <span>See details</span>
        <ExternalLink aria-hidden className="size-3" />
      </a>
    );
  }
  const reset = describeReset(quota);
  if (!reset.label) return <span className={className} />;
  return (
    <span className={cn("text-muted-foreground", className)} title={formatResetMoment(quota.resetAt)}>
      <span>{reset.label}</span>
      {reset.value ? <> <span className="font-medium text-foreground">{reset.value}</span></> : null}
    </span>
  );
}

function LimitLine({ quota }) {
  const kind = limitKind(quota);
  const remaining = limitRemaining(quota);
  const measured = kind === "measured";
  const tone =
    remaining === null || remaining > LOW_REMAINING
      ? "text-foreground"
      : remaining <= DEPLETED_QUOTA_THRESHOLD
        ? "text-destructive"
        : "text-warning";

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 text-[13px] lg:grid-cols-[9rem_minmax(5rem,1fr)_7.5rem_5rem_8.5rem] lg:gap-y-0">
      <span className="truncate font-medium" title={quota.name}>{quota.name}</span>
      <span className="max-lg:order-3 max-lg:col-span-2">
        {measured ? <PunchMeter used={1 - remaining / 100} label={`${quota.name}: used`} /> : null}
      </span>
      <span className="truncate text-muted-foreground max-lg:order-4 lg:text-right" title={usedLabel(quota, kind)}>
        {usedLabel(quota, kind)}
      </span>
      <span className={cn("whitespace-nowrap text-right font-semibold", tone)}>
        {measured ? (
          <>
            <span>{remaining}%</span> <span className="font-normal text-muted-foreground">left</span>
          </>
        ) : (
          <span className={remaining === 0 ? undefined : "font-normal text-muted-foreground"}>
            {kind === "unlimited" ? "Unlimited" : kind === "balance" ? "Balance" : "No limit"}
          </span>
        )}
      </span>
      <ResetCell quota={quota} className="truncate text-right max-lg:order-5" />
    </li>
  );
}

LimitLine.propTypes = { quota: PropTypes.object.isRequired };

/** Every limit of one account. A long list folds to its tightest limits. */
export default function LimitList({ quotas }) {
  const [open, setOpen] = useState(false);
  const foldable = quotas.length > FOLDED + 1;
  const visible =
    foldable && !open
      ? [...quotas].sort((a, b) => (limitRemaining(a) ?? 101) - (limitRemaining(b) ?? 101)).slice(0, FOLDED)
      : quotas;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {visible.map((quota, index) => (
          <LimitLine key={`${getQuotaVisibilityKey(quota)}-${index}`} quota={quota} />
        ))}
      </ul>
      {foldable ? (
        <Button variant="ghost" size="xs" className="-ml-2.5 self-start" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
          {open ? (
            <span>Show only the tightest</span>
          ) : (
            <span>
              <span>Show all limits</span> <span>({quotas.length})</span>
            </span>
          )}
        </Button>
      ) : null}
    </div>
  );
}

LimitList.propTypes = { quotas: PropTypes.arrayOf(PropTypes.object).isRequired };
