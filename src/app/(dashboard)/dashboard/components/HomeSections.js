"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight, KeyRound } from "lucide-react";

import { CHART_COLORS } from "@/shared/utils/chartTheme";
import EmptyState from "@/shared/components/EmptyState";
import Panel from "@/shared/components/Panel";
import StatusPill from "@/shared/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { KeyStateBadge, keyState } from "../endpoint/components/KeyLimitStatus";
import { formatAge, formatCount, formatUsd } from "./format";

/** One figure and the page it comes from; the whole card is the link. */
export function SummaryCard({ icon, title, hint, value, href, children }) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 flex-col rounded-lg border bg-card p-4 outline-none transition-[border-color,background-color] duration-150 hover:border-input hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold">{icon}<span>{title}</span></span>
        <ChevronRight aria-hidden className="size-3.5 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
      </span>
      <span className="text-sm text-muted-foreground">{hint}</span>
      <span className="font-display mt-6 truncate text-xl leading-7">{value}</span>
      <span className="mt-1 text-sm text-muted-foreground">{children}</span>
    </Link>
  );
}
SummaryCard.propTypes = { icon: PropTypes.node, title: PropTypes.string.isRequired, hint: PropTypes.node, value: PropTypes.node, href: PropTypes.string.isRequired, children: PropTypes.node };

/** How many keys work, and which one stops next. */
export function KeysSummary({ keys, href }) {
  const states = keys
    .map((key) => ({ key, state: keyState(key) }))
    .sort((a, b) => a.state.rank - b.state.rank || (b.key.limitStatus?.ratio || 0) - (a.key.limitStatus?.ratio || 0));
  const working = states.filter(({ state }) => !["paused", "expired", "blocked", "denied"].includes(state.id)).length;
  const next = states.find(({ state }) => state.rank < 5);
  return (
    <SummaryCard icon={<KeyRound aria-hidden className="size-4 text-icon-gold" />} title="API keys" hint="One for each app" value={<>{working} <span>working</span></>} href={href}>
      {next ? (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate" data-i18n-skip="true">{next.key.name}</span>
          <KeyStateBadge state={next.state} />
        </span>
      ) : keys.length ? <span>None is near its limit</span> : <span>Create one to start calling</span>}
    </SummaryCard>
  );
}
KeysSummary.propTypes = { keys: PropTypes.array.isRequired, href: PropTypes.string.isRequired };

export function RecentCallsPanel({ requests, href }) {
  return (
    <Panel title="Recent calls" href={href} linkLabel="All calls">
      {requests.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Model</TableHead>
              <TableHead>Status</TableHead>
              <TableHead numeric className="@max-[30rem]:hidden">Tokens</TableHead>
              <TableHead numeric>Age</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((request, index) => (
              <TableRow key={`${request.timestamp}-${request.model}-${index}`}>
                <TableCell className="w-full min-w-28 max-w-0">
                  <span className="block truncate font-medium" title={request.model}>{request.model || "Unknown"}</span>
                </TableCell>
                <TableCell><StatusPill status={request.status} /></TableCell>
                <TableCell numeric className="@max-[30rem]:hidden">{formatCount((Number(request.promptTokens) || 0) + (Number(request.completionTokens) || 0))}</TableCell>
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
    <Panel title="Top models" href={href} linkLabel="Details">
      {models.length ? (
        <ul className="flex flex-col gap-4 px-4 pb-4 pt-2">
          {models.map((model) => (
            <li key={model.name} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium" title={model.name}>{model.name}</span>
                <span className="shrink-0 font-semibold">{formatUsd(model.cost)}</span>
              </div>
              <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full" style={{ backgroundColor: CHART_COLORS[measure], width: `${top ? Math.max(1, (model[measure] / top) * 100) : 0}%` }} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{formatCount(model.requests)} <span>calls</span></p>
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
