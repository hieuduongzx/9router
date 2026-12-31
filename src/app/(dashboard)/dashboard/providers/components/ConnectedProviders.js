"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { Activity, ArrowRight, Ellipsis, FlaskConical, LoaderCircle, Search, Trash2 } from "lucide-react";
import { Badge, EmptyState, SegmentedControl, Toggle } from "@/shared/components";
import SelectionBar from "@/shared/components/SelectionBar";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, ariaSort } from "@/shared/components/ui/table";
import { formatCompact, formatCount, formatMoney } from "@/shared/components/usageFormat";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { getRelativeTime } from "@/shared/utils";
import { CHART_COLORS } from "@/shared/utils/chartTheme";
import { describeError, summariseStats } from "../connectionHealth";
import { providerPath } from "../providerInfo";
import { requestsPath } from "../useProviderTraffic";
import { STATUS_FILTER_OPTIONS, matchesStatusFilter } from "../utils";
import ProviderMark from "./ProviderMark";

const SEARCH_FROM = 9;

function connectionCount({ total, on }) {
  if (total === 0) return "None";
  if (on === total) return String(total);
  return `${on} of ${total} on`;
}

function LastError({ connection }) {
  if (!connection) return null;
  return (
    <span title={connection.lastError || undefined}>
      <span className="text-destructive">{describeError(connection)}</span>
      {connection.lastErrorAt ? <span className="text-muted-foreground">{` · ${getRelativeTime(connection.lastErrorAt)}`}</span> : null}
    </span>
  );
}

LastError.propTypes = { connection: PropTypes.object };

/** Requests with a bar against the busiest provider, so the split reads at a glance. */
function RequestsFigure({ used, max }) {
  if (!used) return <span className="text-muted-foreground">0</span>;
  return (
    <span className="inline-flex flex-col items-end gap-1" title={formatCount(used.requests)}>
      <span>{formatCompact(used.requests)}</span>
      <span aria-hidden className="flex h-1 w-20 justify-end overflow-hidden rounded-full bg-secondary">
        <span className="h-full rounded-full" style={{ backgroundColor: CHART_COLORS.requests, width: `${(used.requests / max) * 100}%` }} />
      </span>
    </span>
  );
}

RequestsFigure.propTypes = { used: PropTypes.object, max: PropTypes.number.isRequired };

function ProviderRow({ card, traffic, maxRequests, selected, testing, testsBusy, onSelect, onToggle, onTest, onDelete }) {
  const shellPath = useShellPath();
  const { id, info, node, stats } = card;
  const href = shellPath(providerPath(id, node));
  const summary = summariseStats(stats);
  const used = traffic?.byProvider[id];

  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell className="w-10"><Checkbox checked={selected} onCheckedChange={onSelect} aria-label={`Select ${info.name}`} /></TableCell>
      <TableCell className="w-full max-w-0 sm:min-w-56">
        <div className="flex min-w-0 items-center gap-3">
          <ProviderMark providerId={id} info={info} />
          <div className="min-w-0">
            <Link href={href} className="block truncate rounded-sm font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring/60">
              {info.name}
            </Link>
            <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm sm:hidden">
              <Badge variant={summary.variant} dot>{summary.label}</Badge>
              <LastError connection={stats.latestError} />
              {used ? (
                <span className="text-muted-foreground">
                  <span>{formatCompact(used.requests)}</span> <span>requests</span><span aria-hidden>, </span><span>{formatMoney(used.cost)}</span>
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden sm:table-cell"><Badge variant={summary.variant} dot>{summary.label}</Badge></TableCell>
      <TableCell numeric className="hidden sm:table-cell">{connectionCount(stats)}</TableCell>
      <TableCell numeric className="hidden sm:table-cell">{traffic ? <RequestsFigure used={used} max={maxRequests} /> : "—"}</TableCell>
      <TableCell numeric className="hidden sm:table-cell">{traffic ? <span className={used ? undefined : "text-muted-foreground"}>{formatMoney(used?.cost)}</span> : "—"}</TableCell>
      <TableCell className="hidden md:table-cell @max-[60rem]:hidden"><LastError connection={stats.latestError} /></TableCell>
      <TableCell>
        {stats.total > 0 ? (
          <Toggle size="sm" checked={!stats.allDisabled} onChange={(on) => onToggle(card, on)} ariaLabel={stats.allDisabled ? `Turn ${info.name} on` : `Turn ${info.name} off`} />
        ) : null}
      </TableCell>
      <TableCell className="pl-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={`More actions for ${info.name}`}>
              {testing ? <LoaderCircle className="animate-spin" /> : <Ellipsis />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild><Link href={href}><ArrowRight />Open</Link></DropdownMenuItem>
            <DropdownMenuItem disabled={testsBusy || !stats.hasActiveConnection} onSelect={() => onTest([id])}><FlaskConical />Test connections</DropdownMenuItem>
            <DropdownMenuItem asChild><Link href={shellPath(requestsPath(id))}><Activity />View requests</Link></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete([card])}><Trash2 />Remove</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

ProviderRow.propTypes = {
  card: PropTypes.object.isRequired,
  traffic: PropTypes.object,
  maxRequests: PropTypes.number.isRequired,
  selected: PropTypes.bool,
  testing: PropTypes.bool,
  testsBusy: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};

/** The providers in use: how each is doing, what it carried this week, and what is wrong with it. */
export default function ConnectedProviders({ cards, traffic, testingId, testsBusy, busy, onToggle, onToggleMany, onTest, onDelete, onAdd }) {
  const [status, setStatus] = useState("all");
  const [failingOnly, setFailingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(null); // { key: "requests" | "cost", direction }; null keeps the usual order
  const [selection, setSelection] = useState(() => new Set());
  const listRef = useRef(null);

  const failingCount = cards.filter((card) => card.stats.error > 0).length;
  const onlyFailing = failingOnly && failingCount > 0;
  const needle = query.trim().toLowerCase();
  const filtered = cards.filter((card) =>
    matchesStatusFilter(status, card.stats)
    && (!onlyFailing || card.stats.error > 0)
    && (!needle || card.info.name.toLowerCase().includes(needle)));
  const figure = (card) => traffic?.byProvider[card.id]?.[sort?.key] || 0;
  const sign = sort?.direction === "asc" ? 1 : -1;
  const visible = sort ? [...filtered].sort((a, b) => sign * (figure(a) - figure(b))) : filtered;
  const maxRequests = useMemo(
    () => Math.max(1, ...cards.map((card) => traffic?.byProvider[card.id]?.requests || 0)),
    [cards, traffic],
  );

  // Only rows in view count, so an action never reaches one a filter has hidden.
  const selected = visible.filter((card) => selection.has(card.id));
  const withConnections = selected.filter((card) => card.stats.total > 0);
  const turnedOn = withConnections.filter((card) => !card.stats.allDisabled);
  const turnedOff = withConnections.filter((card) => card.stats.allDisabled);
  const clearSelection = () => setSelection(new Set());
  const toggleSelected = (id) =>
    setSelection((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const sortable = (key, label) => {
    const direction = sort?.key === key ? sort.direction : null;
    return (
      <TableHead numeric aria-sort={ariaSort(direction)} className="hidden sm:table-cell" title="Last 7 days">
        <TableSortButton
          direction={direction}
          onClick={() => setSort(direction === "asc" ? null : { key, direction: direction === "desc" ? "asc" : "desc" })}
        >
          {label}
        </TableSortButton>
      </TableHead>
    );
  };

  const clearFilters = () => {
    setStatus("all");
    setFailingOnly(false);
    setQuery("");
  };

  return (
    <section aria-labelledby="connected-providers" className="flex flex-col gap-4">
      <div>
        <h2 id="connected-providers" className="text-lg font-semibold">Connected</h2>
        {cards.length > 0 ? <p className="mt-0.5 text-sm text-muted-foreground">Requests and cost are from the last 7 days.</p> : null}
      </div>

      {cards.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          {cards.length >= SEARCH_FROM ? (
            <div className="relative w-full sm:w-64">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search connected" aria-label="Search connected providers" />
            </div>
          ) : null}
          <SegmentedControl ariaLabel="Filter by status" options={STATUS_FILTER_OPTIONS} value={status} onChange={setStatus} />
          {failingCount > 0 ? (
            <Button type="button" size="sm" variant={onlyFailing ? "default" : "outline"} aria-pressed={onlyFailing} onClick={() => setFailingOnly(!onlyFailing)}>
              {failingCount === 1 ? "1 with errors" : `${failingCount} with errors`}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div ref={listRef} className="overflow-hidden rounded-lg border bg-card">
        {cards.length === 0 ? (
          <EmptyState
            compact
            title="No providers connected yet"
            description="Router2k sends requests on to a provider. Add one and its models become available."
            action={<Button type="button" size="sm" onClick={onAdd}>Add a provider</Button>}
          />
        ) : visible.length === 0 ? (
          <EmptyState compact title="No provider matches" action={<Button type="button" size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    data-select-all
                    checked={selected.length === visible.length ? true : selected.length > 0 ? "indeterminate" : false}
                    onCheckedChange={() => setSelection(selected.length === visible.length ? new Set() : new Set(visible.map((card) => card.id)))}
                    aria-label="Select all shown providers"
                  />
                </TableHead>
                <TableHead>Provider</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead numeric className="hidden sm:table-cell">Connections</TableHead>
                {sortable("requests", "Requests")}
                {sortable("cost", "Cost")}
                <TableHead className="hidden md:table-cell @max-[60rem]:hidden">Last error</TableHead>
                <TableHead>On</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((card) => (
                <ProviderRow
                  key={card.id}
                  card={card}
                  traffic={traffic}
                  maxRequests={maxRequests}
                  selected={selection.has(card.id)}
                  testing={testingId === card.id}
                  testsBusy={testsBusy}
                  onSelect={() => toggleSelected(card.id)}
                  onToggle={onToggle}
                  onTest={onTest}
                  onDelete={onDelete}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {selected.length > 0 ? (
        <SelectionBar count={selected.length} label="Selected providers" listRef={listRef} onClear={clearSelection}>
          <Button type="button" variant="outline" disabled={busy || testsBusy || turnedOn.length === 0} onClick={() => onTest(turnedOn.map((card) => card.id))}>
            {testsBusy ? <LoaderCircle className="animate-spin" /> : null}Test
          </Button>
          {turnedOff.length > 0 ? <Button type="button" variant="outline" disabled={busy} onClick={() => onToggleMany(turnedOff, true)}>Turn on</Button> : null}
          {turnedOn.length > 0 ? <Button type="button" variant="outline" disabled={busy} onClick={() => onToggleMany(turnedOn, false)}>Turn off</Button> : null}
          <Button type="button" variant="outline" className="text-destructive" disabled={busy} onClick={() => onDelete(selected)}>Remove</Button>
        </SelectionBar>
      ) : null}
    </section>
  );
}

ConnectedProviders.propTypes = {
  cards: PropTypes.array.isRequired,
  /** Result of useTraffic; null while it loads */
  traffic: PropTypes.object,
  testingId: PropTypes.string,
  testsBusy: PropTypes.bool,
  busy: PropTypes.bool,
  onToggle: PropTypes.func.isRequired,
  onToggleMany: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
};
