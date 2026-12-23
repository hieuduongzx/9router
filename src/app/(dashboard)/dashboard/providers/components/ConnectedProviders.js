"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowRight, Ellipsis, FlaskConical, LoaderCircle, Search } from "lucide-react";
import { Badge, EmptyState, SegmentedControl, Toggle } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { getRelativeTime } from "@/shared/utils";
import { describeError, summariseStats } from "../connectionHealth";
import { providerPath } from "../providerInfo";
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

function ProviderRow({ card, testing, testsBusy, onToggle, onTest }) {
  const shellPath = useShellPath();
  const { id, info, node, stats } = card;
  const href = shellPath(providerPath(id, node));
  const summary = summariseStats(stats);

  return (
    <TableRow>
      <TableCell className="w-full max-w-0 sm:min-w-56">
        <div className="flex min-w-0 items-center gap-3">
          <ProviderMark providerId={id} info={info} />
          <div className="min-w-0">
            <Link href={href} className="block truncate rounded-sm font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring/60">
              {info.name}
            </Link>
            <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] sm:hidden">
              <Badge variant={summary.variant} dot>{summary.label}</Badge>
              <LastError connection={stats.latestError} />
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden sm:table-cell"><Badge variant={summary.variant} dot>{summary.label}</Badge></TableCell>
      <TableCell numeric className="hidden sm:table-cell">{connectionCount(stats)}</TableCell>
      <TableCell className="hidden md:table-cell"><LastError connection={stats.latestError} /></TableCell>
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
            <DropdownMenuItem disabled={testsBusy || !stats.hasActiveConnection} onSelect={() => onTest("provider", id)}><FlaskConical />Test connections</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

ProviderRow.propTypes = {
  card: PropTypes.object.isRequired,
  testing: PropTypes.bool,
  testsBusy: PropTypes.bool,
  onToggle: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
};

/** The providers in use, healthiest first, with what is wrong with the others. */
export default function ConnectedProviders({ cards, testingId, testsBusy, onToggle, onTest, onAdd }) {
  const [status, setStatus] = useState("all");
  const [failingOnly, setFailingOnly] = useState(false);
  const [query, setQuery] = useState("");

  const failingCount = cards.filter((card) => card.stats.error > 0).length;
  const onlyFailing = failingOnly && failingCount > 0;
  const needle = query.trim().toLowerCase();
  const visible = cards.filter((card) =>
    matchesStatusFilter(status, card.stats)
    && (!onlyFailing || card.stats.error > 0)
    && (!needle || card.info.name.toLowerCase().includes(needle)));

  const clearFilters = () => {
    setStatus("all");
    setFailingOnly(false);
    setQuery("");
  };

  return (
    <section aria-labelledby="connected-providers" className="flex flex-col gap-4">
      <h2 id="connected-providers" className="text-lg font-semibold">Connected</h2>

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

      <div className="overflow-hidden rounded-xl border bg-card">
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
                <TableHead>Provider</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead numeric className="hidden sm:table-cell">Connections</TableHead>
                <TableHead className="hidden md:table-cell">Last error</TableHead>
                <TableHead>On</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((card) => (
                <ProviderRow key={card.id} card={card} testing={testingId === card.id} testsBusy={testsBusy} onToggle={onToggle} onTest={onTest} />
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  );
}

ConnectedProviders.propTypes = {
  cards: PropTypes.array.isRequired,
  testingId: PropTypes.string,
  testsBusy: PropTypes.bool,
  onToggle: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
};
