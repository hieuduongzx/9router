"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronDown } from "lucide-react";
import SegmentedControl from "@/shared/components/SegmentedControl";
import StatTile from "@/shared/components/StatTile";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatAgo, formatCompact, formatCount, formatMoney, formatPercent } from "@/shared/components/usageFormat";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { CHART_COLORS } from "@/shared/utils/chartTheme";
import { TRAFFIC_PERIOD, requestsPath, useProviderBreakdown } from "../useProviderTraffic";

const PERIODS = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];
const TOP_ROWS = 5;
const FIGURE_LINK = "touch-target rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
/** Requests without an account; they have no page to open. */
const NO_ACCOUNT = new Set(["__local__", "__unassigned__"]);

/** One bar per day or hour. The figure above it is the total; hovering a bar gives its own. */
function Bars({ points, metric, format }) {
  const max = Math.max(...points.map((point) => point[metric]), 0);
  if (max === 0) return null;
  return (
    <div aria-hidden className="flex h-full items-end gap-0.5">
      {points.map((point, index) => (
        <span key={`${point.label}-${index}`} title={`${point.label}: ${format(point[metric])}`} className="flex h-full min-w-0 flex-1 items-end">
          <span
            className="w-full rounded-t-[2px]"
            style={{ height: `${Math.max(point[metric] > 0 ? 6 : 2, (point[metric] / max) * 100)}%`, backgroundColor: point[metric] > 0 ? CHART_COLORS[metric] : "var(--border)" }}
          />
        </span>
      ))}
    </div>
  );
}

Bars.propTypes = { points: PropTypes.array.isRequired, metric: PropTypes.string.isRequired, format: PropTypes.func.isRequired };

function TopList({ title, rows, hrefFor }) {
  const max = Math.max(1, ...rows.map((row) => row.requests));
  return (
    <div className="min-w-0 px-4 py-4 sm:px-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ol className="mt-3 flex flex-col gap-3">
        {rows.slice(0, TOP_ROWS).map((row) => {
          const href = hrefFor(row);
          return (
            <li key={row.id || row.name} className="min-w-0 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                {href ? (
                  <Link href={href} title={row.name} data-i18n-skip="true" className="min-w-0 truncate rounded-sm font-medium outline-none underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60">{row.name}</Link>
                ) : <span className="min-w-0 truncate font-medium">{row.name}</span>}
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <span>{formatCount(row.requests)}</span> <span>requests</span>
                  <span className="ml-3 font-medium text-foreground">{formatMoney(row.cost)}</span>
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full" style={{ backgroundColor: CHART_COLORS.requests, width: `${(row.requests / max) * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ol>
      {rows.length > TOP_ROWS ? (
        <p className="mt-3 text-sm text-muted-foreground"><span>{rows.length - TOP_ROWS}</span> <span>more in this period</span></p>
      ) : null}
    </div>
  );
}

TopList.propTypes = { title: PropTypes.string.isRequired, rows: PropTypes.array.isRequired, hrefFor: PropTypes.func.isRequired };

/** What one provider was used for: figures first, the models and accounts behind them on request. */
export default function ProviderUsage({ providerId }) {
  const shellPath = useShellPath();
  const [period, setPeriod] = useState(TRAFFIC_PERIOD);
  const [expanded, setExpanded] = useState(false);
  const { breakdown, error, loading } = useProviderBreakdown(providerId, period);

  // Figures are extra here; the connections below work without them.
  if (error) return null;
  if (!breakdown) return (
    <div className="rounded-lg border bg-card" role="status" aria-label="Loading usage">
      <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5"><Skeleton className="h-5 w-24" /><Skeleton className="h-7 w-44" /></div>
      <div className="grid gap-6 border-t p-4 sm:grid-cols-3 sm:px-5">
        {[0, 1, 2].map((index) => <div key={index} className="flex flex-col gap-3"><Skeleton className="h-4 w-20" /><Skeleton className="h-8 w-24" /><Skeleton className="h-10 w-full" /></div>)}
      </div>
    </div>
  );

  const { totals, byStatus, points } = breakdown;
  // Rate limited requests are counted apart: the provider said "later", it did not break.
  const { error: failed, rate_limited: rateLimited } = byStatus;
  const requests = (filters) => shellPath(requestsPath(providerId, { period, ...filters }));

  return (
    <section aria-labelledby={`usage-${providerId}`} className="overflow-hidden rounded-lg border bg-card" aria-busy={loading || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={`usage-${providerId}`} className="text-base font-semibold">Usage</h2>
          {totals.lastUsed ? <p className="text-sm text-muted-foreground"><span>Last request</span> <span>{formatAgo(totals.lastUsed)}</span></p> : null}
        </div>
        <SegmentedControl ariaLabel="Time range" options={PERIODS} value={period} onChange={setPeriod} />
      </div>

      {totals.requests === 0 ? (
        <p className="border-t px-4 py-5 text-sm text-muted-foreground sm:px-5">No requests went to this provider in this period.</p>
      ) : (
        <div className={cn("transition-opacity", loading && "opacity-60")}>
          <div className="grid border-t max-sm:divide-y sm:grid-cols-3 sm:divide-x">
            <StatTile tint="blue" label="Requests" value={formatCompact(totals.requests)} href={requests()} chart={<Bars points={points} metric="requests" format={formatCount} />} />
            <StatTile
              tint="orange"
              label="Cost"
              value={formatMoney(totals.cost)}
              sub={<><span>{formatPercent(totals.cost, breakdown.system.cost)}</span> <span>of what all providers cost</span></>}
              chart={<Bars points={points} metric="cost" format={formatMoney} />}
            />
            <StatTile
              label="Failed"
              value={failed > 0 ? <Link href={requests({ status: "error" })} title="Open these requests" className={FIGURE_LINK}>{formatCompact(failed)}</Link> : "0"}
              unit={formatPercent(failed, totals.requests)}
              bar={{ value: failed / totals.requests, chip: "danger" }}
              sub={rateLimited > 0 ? <Link href={requests({ status: "rate_limited" })} title="Open these requests" className={FIGURE_LINK}>{`${formatCount(rateLimited)} rate limited`}</Link> : "None rate limited"}
            />
          </div>
          {expanded ? (
            <div className="grid border-t max-md:divide-y md:grid-cols-2 md:divide-x">
              <TopList title="Models" rows={breakdown.models} hrefFor={(row) => (row.id ? requests({ model: row.id }) : "")} />
              <TopList title="Accounts" rows={breakdown.users} hrefFor={(row) => (NO_ACCOUNT.has(row.id) ? "" : shellPath(`/dashboard/users/${row.id}`))} />
            </div>
          ) : null}
          <div className="border-t px-4 py-2 sm:px-5">
            <Button type="button" size="sm" variant="ghost" className="-ml-3" onClick={() => setExpanded((shown) => !shown)} aria-expanded={expanded}>
              {expanded ? "Hide models and accounts" : "Show models and accounts"}
              <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

ProviderUsage.propTypes = { providerId: PropTypes.string.isRequired };
