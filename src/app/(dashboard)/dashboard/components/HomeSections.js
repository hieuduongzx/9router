"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight, KeyRound } from "lucide-react";

import { CHART_COLORS } from "@/shared/utils/chartTheme";
import EmptyState from "@/shared/components/EmptyState";
import Panel from "@/shared/components/Panel";
import RequestDetailDrawer from "@/shared/components/RequestDetailDrawer";
import StatusPill from "@/shared/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { cn } from "@/shared/utils/cn";
import { getInputTokens, getOutputTokens } from "@/shared/utils/requestTokens";
import { KeyStateBadge, keyState } from "../endpoint/components/KeyLimitStatus";
import { formatAge, formatCount, formatUsd } from "./format";

/** One figure and the page it comes from; the whole card is the link. */
export function SummaryCard({ tint = "bg-card", icon, title, hint, value, href, children }) {
  return (
    <Link
      href={href}
      className={cn("group flex min-w-0 flex-col rounded-lg border p-4 outline-none transition-colors duration-150 hover:border-foreground/25 focus-visible:ring-[3px] focus-visible:ring-ring/60", tint)}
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
SummaryCard.propTypes = { tint: PropTypes.string, icon: PropTypes.node, title: PropTypes.string.isRequired, hint: PropTypes.node, value: PropTypes.node, href: PropTypes.string.isRequired, children: PropTypes.node };

/** How many keys work, and which one stops next. */
export function KeysSummary({ keys, href }) {
  const states = keys
    .map((key) => ({ key, state: keyState(key) }))
    .sort((a, b) => a.state.rank - b.state.rank || (b.key.limitStatus?.ratio || 0) - (a.key.limitStatus?.ratio || 0));
  const working = states.filter(({ state }) => !["paused", "expired", "blocked", "denied"].includes(state.id)).length;
  const next = states.find(({ state }) => state.rank < 5);
  return (
    <SummaryCard tint="bg-tint-violet" icon={<KeyRound aria-hidden className="size-4 text-icon-violet" />} title="API keys" hint="One for each app" value={<>{working} <span>working</span></>} href={href}>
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

/** `calls`: the newest entries of `/api/usage/request-details`. A row opens what the Logs page would show for it. */
export function RecentCallsPanel({ calls, href }) {
  const [openIndex, setOpenIndex] = useState(null);
  // Kept while the drawer slides out, so it does not go blank on the way.
  const [detail, setDetail] = useState(null);
  const show = (index) => {
    setOpenIndex(index);
    setDetail(calls[index]);
  };
  return (
    <Panel title="Recent calls" href={href} linkLabel="All calls">
      {calls.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Model</TableHead>
              <TableHead>Status</TableHead>
              <TableHead numeric className="@max-[34rem]:hidden">Tokens</TableHead>
              <TableHead numeric className="@max-[26rem]:hidden">Cost</TableHead>
              <TableHead numeric>Age</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {calls.map((call, index) => (
              <TableRow key={call.id} className="cursor-pointer" onClick={() => show(index)}>
                <TableCell className="w-full min-w-28 max-w-0">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    title={call.model}
                    onClick={(event) => {
                      event.stopPropagation();
                      show(index);
                    }}
                    className="touch-target block max-w-full truncate rounded-sm text-left font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring/60"
                  >
                    {call.model || "Unknown"}
                  </button>
                </TableCell>
                <TableCell><StatusPill status={call.status} /></TableCell>
                <TableCell numeric className="text-muted-foreground @max-[34rem]:hidden">{formatCount(getInputTokens(call.tokens) + getOutputTokens(call.tokens))}</TableCell>
                <TableCell numeric className="font-semibold @max-[26rem]:hidden">{formatUsd(call.cost)}</TableCell>
                <TableCell numeric className="text-muted-foreground">
                  <time dateTime={call.timestamp} title={new Date(call.timestamp).toLocaleString()}>{formatAge(call.timestamp)}</time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState compact title="No recent calls" description="Calls appear here a moment after they are answered." />
      )}
      <RequestDetailDrawer
        detail={detail}
        isOpen={openIndex !== null}
        onClose={() => setOpenIndex(null)}
        showProviderDetails={false}
        onPrev={() => show(openIndex - 1)}
        onNext={() => show(openIndex + 1)}
        hasPrev={openIndex > 0}
        hasNext={openIndex !== null && openIndex < calls.length - 1}
      />
    </Panel>
  );
}
RecentCallsPanel.propTypes = { calls: PropTypes.array.isRequired, href: PropTypes.string.isRequired };

/** `models`: [{ name, requests, cost }], highest spend first. Each one opens its own calls. */
export function TopModelsPanel({ models, href, modelHref }) {
  // Free models have no spend to rank by, so fall back to call counts.
  const measure = models.some((model) => model.cost > 0) ? "cost" : "requests";
  const top = models.reduce((max, model) => Math.max(max, model[measure]), 0);

  return (
    <Panel title="Top models" href={href} linkLabel="Details">
      {models.length ? (
        <ul className="flex flex-col gap-1 px-2 pb-2">
          {models.map((model) => (
            <li key={model.name} className="min-w-0">
              <Link href={modelHref(model.name)} className="block rounded-md px-2 py-2 outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium" title={model.name}>{model.name}</span>
                <span className="shrink-0 font-semibold">{formatUsd(model.cost)}</span>
              </div>
              <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full" style={{ backgroundColor: CHART_COLORS[measure], width: `${top ? Math.max(1, (model[measure] / top) * 100) : 0}%` }} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{formatCount(model.requests)} <span>calls</span></p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact title="No model used in this period" />
      )}
    </Panel>
  );
}
TopModelsPanel.propTypes = { models: PropTypes.array.isRequired, href: PropTypes.string.isRequired, modelHref: PropTypes.func.isRequired };
