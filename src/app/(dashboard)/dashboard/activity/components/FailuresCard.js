"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";
import ProviderIcon from "@/shared/components/ProviderIcon";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Card } from "@/shared/components/ui/card";
import { formatAgo, formatCount, formatPercent } from "@/shared/components/usageFormat";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { failureClusters, requestsHref } from "./activityData";

const VISIBLE_ROWS = 5;
const GROUPS = [
  { value: "model", label: "By model" },
  { value: "account", label: "By account" },
];
const OUTCOMES = [
  { key: "success", label: "Succeeded", bar: "bg-chart-4" },
  { key: "error", label: "Failed", bar: "bg-destructive" },
  { key: "rate_limited", label: "Rate limited", bar: "bg-warning" },
  { key: "other", label: "Other", bar: "bg-input" },
];

function OutcomeBar({ byStatus }) {
  const total = OUTCOMES.reduce((sum, outcome) => sum + (byStatus[outcome.key] || 0), 0);
  if (!total) return null;
  const present = OUTCOMES.filter((outcome) => byStatus[outcome.key] > 0);
  return (
    <div className="px-5 pb-5 sm:px-6">
      <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        {/* A typical 98% success rate would leave failures too thin to see without a floor. */}
        {present.map((outcome) => (
          <span key={outcome.key} className={outcome.bar} style={{ flexGrow: byStatus[outcome.key], flexBasis: 0, minWidth: 6 }} />
        ))}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
        {present.map((outcome) => (
          <div key={outcome.key} className="flex items-center gap-2">
            <dt className="flex items-center gap-2 text-muted-foreground">
              <span aria-hidden className={cn("size-2 rounded-full", outcome.bar)} />
              {outcome.label}
            </dt>
            <dd className="font-medium">
              {formatCount(byStatus[outcome.key])}
              <span className="ml-1.5 font-normal text-muted-foreground">{formatPercent(byStatus[outcome.key], total)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

OutcomeBar.propTypes = { byStatus: PropTypes.object.isRequired };

function Row({ href, icon, title, detail, detailTitle, aside }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-w-0 items-center gap-3 px-5 py-3 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60 sm:px-6"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium" title={title}>{title}</span>
          {detail ? <span className="block truncate text-[13px] text-muted-foreground" title={detailTitle || detail}>{detail}</span> : null}
        </span>
        <span className="shrink-0 text-right text-[13px]">{aside}</span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

Row.propTypes = {
  href: PropTypes.string.isRequired,
  icon: PropTypes.node,
  title: PropTypes.string,
  detail: PropTypes.string,
  detailTitle: PropTypes.string,
  aside: PropTypes.node,
};

/** What an operator opens this page for: which provider accounts are down, and whose requests fail. */
export default function FailuresCard({ data, accounts }) {
  const shellPath = useShellPath();
  const [groupBy, setGroupBy] = useState("model");
  const byStatus = data.stats.byStatus || {};
  const failed = (byStatus.error || 0) + (byStatus.rate_limited || 0);
  const down = accounts.filter((account) => account.state === "failing");
  const clusters = useMemo(() => failureClusters(data.failures, groupBy, data.system.users), [data, groupBy]);
  const visible = clusters.slice(0, VISIBLE_ROWS);
  const largest = visible[0] ? visible[0].failed + visible[0].rateLimited : 0;
  const activity = shellPath("/dashboard/activity");

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <h2 className="px-5 pb-4 pt-5 text-base font-semibold sm:px-6">What is failing</h2>
      <OutcomeBar byStatus={byStatus} />

      {down.length ? (
        <section className="border-t border-border" aria-labelledby="failing-accounts">
          <h3 id="failing-accounts" className="px-5 pb-1 pt-4 text-[13px] font-medium text-muted-foreground sm:px-6">Provider accounts</h3>
          <ul className="divide-y divide-border">
            {down.map((account) => (
              <Row
                key={account.id}
                href={shellPath(`/dashboard/providers/${account.providerId}`)}
                icon={<ProviderIcon providerId={account.providerId} alt="" size={24} className="size-6 shrink-0 rounded-sm object-contain" fallbackText={account.providerName.slice(0, 2).toUpperCase()} />}
                title={account.name}
                detail={account.lastError || account.providerName}
                aside={<span className="font-medium text-destructive">Failing</span>}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {clusters.length ? (
        <section className="border-t border-border" aria-labelledby="failing-requests">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-2 pt-4 sm:px-6">
            <h3 id="failing-requests" className="text-[13px] font-medium text-muted-foreground">Requests</h3>
            <SegmentedControl size="sm" ariaLabel="Group failures" options={GROUPS} value={groupBy} onChange={setGroupBy} />
          </div>
          <ul className="divide-y divide-border">
            {visible.map((cluster) => {
              const count = cluster.failed + cluster.rateLimited;
              return (
                <Row
                  key={cluster.key}
                  href={requestsHref(activity, data.period, { ...cluster.params, status: cluster.failed >= cluster.rateLimited ? "error" : "rate_limited" })}
                  title={cluster.title}
                  detail={cluster.detail}
                  aside={(
                    <span className="flex items-center gap-4">
                      <span className="text-muted-foreground max-sm:hidden">{formatAgo(cluster.last)}</span>
                      <span aria-hidden className="flex h-1.5 w-20 gap-px overflow-hidden rounded-full bg-secondary max-sm:hidden">
                        <span className="bg-destructive" style={{ width: `${(cluster.failed / largest) * 100}%` }} />
                        <span className="bg-warning" style={{ width: `${(cluster.rateLimited / largest) * 100}%` }} />
                      </span>
                      <span className="min-w-6 font-semibold">{formatCount(count)}</span>
                    </span>
                  )}
                />
              );
            })}
          </ul>
          {data.failureTotal > data.failures.length ? (
            <p className="border-t border-border px-5 py-3 text-[13px] text-muted-foreground sm:px-6">Ranked from the latest failures, up to 100 of each kind.</p>
          ) : null}
        </section>
      ) : null}

      {!down.length && !clusters.length ? (
        <p className="border-t border-border px-5 py-6 text-sm text-muted-foreground sm:px-6">
          {failed
            ? "Failures were counted, but no request details were kept. Turn on request logging in Settings to see which model and account they came from."
            : "No provider account is failing, and no request failed in this period."}
        </p>
      ) : null}
    </Card>
  );
}

FailuresCard.propTypes = { data: PropTypes.object.isRequired, accounts: PropTypes.array.isRequired };
