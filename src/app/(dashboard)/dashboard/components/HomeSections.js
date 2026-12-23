"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowRight } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import StatusPill from "@/shared/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { cn } from "@/shared/utils/cn";
import { usageChartHasData } from "@/shared/utils/usageChart";
import { KeyLimitMeter, KeyStateBadge, keyState } from "../endpoint/components/KeyLimitStatus";
import TrafficTrendChart from "./TrafficTrendChart";
import { formatAge, formatCompact, formatCount, formatDate, formatUsd } from "./format";

export function Panel({ title, href, linkLabel, className, children }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-xl border bg-card", className)}>
      <div className="flex min-h-9 items-center justify-between gap-3 px-5 pb-2 pt-4 sm:px-6">
        <h2 className="text-base font-semibold">{title}</h2>
        {href ? (
          <Link
            href={href}
            className="-mr-1.5 inline-flex h-9 items-center gap-1 rounded-md px-1.5 text-[13px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            {linkLabel}
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}
Panel.propTypes = {
  title: PropTypes.string.isRequired,
  href: PropTypes.string,
  linkLabel: PropTypes.string,
  className: PropTypes.string,
  children: PropTypes.node,
};

/** Spend, calls and tokens: three figures that also choose what the chart draws. */
export function ActivityPanel({ stats, points }) {
  const [metric, setMetric] = useState("cost");
  const status = stats?.byStatus || {};
  const failed = (Number(status.error) || 0) + (Number(status.other) || 0);
  const limited = Number(status.rate_limited) || 0;
  const input = Number(stats?.totalPromptTokens) || 0;
  const output = Number(stats?.totalCompletionTokens) || 0;
  const cached = Number(stats?.totalCachedTokens) || 0;

  const figures = [
    { id: "cost", label: "Spend", value: formatUsd(stats?.totalCost), sub: <span>Estimated from published rates</span> },
    {
      id: "requests",
      label: "Calls",
      value: formatCount(stats?.totalRequests),
      sub:
        failed || limited ? (
          <>
            {failed ? <>{formatCount(failed)} <span>failed</span></> : null}
            {failed && limited ? ", " : null}
            {limited ? <>{formatCount(limited)} <span>rate limited</span></> : null}
          </>
        ) : (
          <span>No failures</span>
        ),
    },
    {
      id: "tokens",
      label: "Tokens",
      value: formatCompact(input + output),
      sub: (
        <>
          {formatCompact(input)} <span>in</span>, {formatCompact(output)} <span>out</span>
          {cached ? <>, {formatCompact(cached)} <span>cached</span></> : null}
        </>
      ),
    },
  ];

  return (
    <section aria-label="Activity" className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <div role="group" aria-label="Chart metric" className="grid grid-cols-3 divide-x border-b">
        {figures.map((figure) => (
          <button
            key={figure.id}
            type="button"
            aria-pressed={metric === figure.id}
            onClick={() => setMetric(figure.id)}
            className={cn(
              "relative min-w-0 px-3 py-4 text-left outline-none transition-colors duration-150 sm:px-6 sm:py-5",
              "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
              metric === figure.id && "after:bg-primary",
            )}
          >
            <span className={cn("block text-sm font-medium", metric !== figure.id && "text-muted-foreground")}>{figure.label}</span>
            <span className="font-display mt-1 block truncate text-xl leading-8 sm:text-[1.75rem] sm:leading-9">{figure.value}</span>
            <span className="block truncate text-[13px] text-muted-foreground max-sm:hidden">{figure.sub}</span>
          </button>
        ))}
      </div>
      <div className="px-3 pb-4 pt-5 sm:px-5">
        {usageChartHasData(points) ? (
          <TrafficTrendChart data={points} metric={metric} />
        ) : (
          <EmptyState compact title="No calls in this period" description="Choose a longer time range to see earlier traffic." className="min-h-60" />
        )}
      </div>
    </section>
  );
}
ActivityPanel.propTypes = { stats: PropTypes.object, points: PropTypes.array.isRequired };

const KEYS_SHOWN = 5;

/** Keys ordered by how soon they stop working. */
export function KeysPanel({ keys, usage, href }) {
  const rows = keys
    .map((key) => ({ key, state: keyState(key) }))
    .sort((a, b) => a.state.rank - b.state.rank || (b.key.limitStatus?.ratio || 0) - (a.key.limitStatus?.ratio || 0));

  return (
    <Panel title="Keys" href={href} linkLabel={keys.length > KEYS_SHOWN ? "All keys" : "Manage keys"}>
      {rows.length ? (
        <ul className="divide-y">
          {rows.slice(0, KEYS_SHOWN).map(({ key, state }) => {
            const calls = Number(usage?.[key.id]?.requests) || 0;
            return (
              <li key={key.id} className="px-5 py-3.5 sm:px-6">
                <div className="flex min-h-6 items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-semibold" title={key.name}>{key.name}</span>
                  {state.id === "active" ? null : <KeyStateBadge state={state} />}
                </div>
                {key.limitStatus?.limit ? <KeyLimitMeter status={key.limitStatus} className="mt-1" /> : null}
                {key.expiresAt ? (
                  <p className="mt-0.5 text-[13px] text-muted-foreground">
                    <span>{state.id === "expired" ? "Expired" : "Expires"}</span> <span>{formatDate(key.expiresAt)}</span>
                  </p>
                ) : key.limitStatus?.limit ? null : (
                  <p className="mt-0.5 text-[13px] text-muted-foreground">
                    <span>No limit</span>
                    {usage ? <>, {formatCount(calls)} <span>calls this week</span></> : null}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact title="No keys" description="Your apps can't call until you create one." />
      )}
    </Panel>
  );
}
KeysPanel.propTypes = { keys: PropTypes.array.isRequired, usage: PropTypes.object, href: PropTypes.string.isRequired };

export function RecentCallsPanel({ requests, href }) {
  return (
    <Panel title="Recent calls" href={href} linkLabel="All calls">
      {requests.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Status</TableHead>
              <TableHead numeric className="max-sm:hidden">Tokens in</TableHead>
              <TableHead numeric className="max-sm:hidden">Tokens out</TableHead>
              <TableHead numeric>Age</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((request, index) => (
              <TableRow key={`${request.timestamp}-${request.model}-${index}`}>
                <TableCell className="max-w-64 max-sm:max-w-40">
                  <span className="block truncate font-medium" title={request.model}>{request.model || "Unknown"}</span>
                </TableCell>
                <TableCell><StatusPill status={request.status} /></TableCell>
                <TableCell numeric className="max-sm:hidden">{formatCount(request.promptTokens)}</TableCell>
                <TableCell numeric className="max-sm:hidden">{formatCount(request.completionTokens)}</TableCell>
                <TableCell numeric className="text-muted-foreground">
                  <time dateTime={request.timestamp} title={new Date(request.timestamp).toLocaleString()}>{formatAge(request.timestamp)}</time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState compact title="No recent calls" description="Calls appear here a moment after they are answered." />
      )}
    </Panel>
  );
}
RecentCallsPanel.propTypes = { requests: PropTypes.array.isRequired, href: PropTypes.string.isRequired };

/** `models`: [{ name, requests, cost }], highest spend first. */
export function TopModelsPanel({ models, href }) {
  // Free models have no spend to rank by, so fall back to call counts.
  const measure = models.some((model) => model.cost > 0) ? "cost" : "requests";
  const top = models.reduce((max, model) => Math.max(max, model[measure]), 0);

  return (
    <Panel title="Top models" href={href} linkLabel="Usage by model">
      {models.length ? (
        <ul className="flex flex-col gap-4 px-5 pb-5 pt-2 sm:px-6">
          {models.map((model) => (
            <li key={model.name} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium" title={model.name}>{model.name}</span>
                <span className="shrink-0 font-semibold">{formatUsd(model.cost)}</span>
              </div>
              <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary" style={{ width: `${top ? Math.max(1, (model[measure] / top) * 100) : 0}%` }} />
              </div>
              <p className="mt-1 text-[13px] text-muted-foreground">{formatCount(model.requests)} <span>calls</span></p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact title="No model used in this period" />
      )}
    </Panel>
  );
}
TopModelsPanel.propTypes = { models: PropTypes.array.isRequired, href: PropTypes.string.isRequired };
