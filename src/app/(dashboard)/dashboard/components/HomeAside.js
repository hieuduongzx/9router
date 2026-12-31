"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { KeyRound, Wallet } from "lucide-react";

import AsideSection from "@/shared/components/AsideSection";
import { cn } from "@/shared/utils/cn";
import { formatAge, formatCents, formatCount } from "./format";

const CHANGE_LABELS = { signup_bonus: "Signup credit", topup: "Top-up", deduction: "Deduction", set_balance: "Balance set" };
const CHANGES_SHOWN = 5;

/** One bar per day. Empty days keep a short stub, so gaps read as "nothing", not as missing. */
export function RequestStrip({ points, href }) {
  const total = points.reduce((sum, point) => sum + (Number(point.requests) || 0), 0);
  const top = Math.max(1, ...points.map((point) => Number(point.requests) || 0));
  return (
    <AsideSection
      title="Requests"
      href={href}
      summary={total ? <><span>{formatCount(total)}</span> <span>in the last 30 days</span></> : "None in the last 30 days"}
    >
      <div role="img" aria-label={`${formatCount(total)} requests in the last 30 days`} className="mt-4 flex h-12 items-end gap-[3px]">
        {points.map((point, index) => {
          const requests = Number(point.requests) || 0;
          return (
            <span
              key={`${point.label}-${index}`}
              title={`${point.label}: ${formatCount(requests)}`}
              className={cn("min-w-0 flex-1 rounded-[1px]", requests ? "bg-chip-requests hover:bg-foreground" : "bg-secondary")}
              style={{ height: requests ? `${Math.max(14, (requests / top) * 100)}%` : "14%" }}
            />
          );
        })}
      </div>
    </AsideSection>
  );
}
RequestStrip.propTypes = { points: PropTypes.array.isRequired, href: PropTypes.string.isRequired };

/** Balance entries and new keys in one list, newest first. */
export function RecentChanges({ entries, keys, billingHref, keysHref }) {
  const changes = [
    ...entries.map((entry) => ({
      id: entry.id,
      at: entry.createdAt,
      icon: Wallet,
      iconClass: "text-icon-orange",
      label: CHANGE_LABELS[entry.type] || "Adjustment",
      detail: `${entry.amountCents > 0 ? "+" : ""}${formatCents(entry.amountCents)}`,
      href: billingHref,
    })),
    ...keys.map((key) => ({
      id: key.id,
      at: key.createdAt,
      icon: KeyRound,
      iconClass: "text-icon-violet",
      label: "Key created",
      detail: key.name,
      href: keysHref,
    })),
  ]
    .filter((change) => change.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, CHANGES_SHOWN);

  return (
    <AsideSection title="Account changes" summary="Balance and keys">
      {changes.length ? (
        <ul className="mt-3 grid gap-0.5">
          {changes.map((change) => (
            <li key={change.id}>
              <Link href={change.href} className="-mx-1.5 flex items-center gap-2.5 rounded-md px-1.5 py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60">
                <change.icon aria-hidden className={cn("size-3.5 shrink-0", change.iconClass)} />
                <span className="min-w-0 flex-1 truncate">
                  <span>{change.label}</span> <span className="text-muted-foreground" data-i18n-skip="true">{change.detail}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatAge(change.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-muted-foreground">Nothing has changed yet.</p>}
    </AsideSection>
  );
}
RecentChanges.propTypes = { entries: PropTypes.array.isRequired, keys: PropTypes.array.isRequired, billingHref: PropTypes.string.isRequired, keysHref: PropTypes.string.isRequired };
