"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";
import PropTypes from "prop-types";
import ProviderIcon from "@/shared/components/ProviderIcon";
import StatTile from "@/shared/components/StatTile";
import StatusPill from "@/shared/components/StatusPill";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatAgo, formatCompact, formatCount, formatMoney, formatPercent } from "@/shared/components/usageFormat";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { providerLabel } from "@/shared/utils/providerLabel";
import { cn } from "@/shared/utils/cn";
import ActivityState from "./ActivityState";
import RequestCount from "./RequestCount";
import StatisticsButton from "./StatisticsButton";
import { accountRows, CONNECTION_STATES, providerRows, requestsHref } from "./activityData";

const ProviderTopology = dynamic(() => import("./ProviderTopology"), {
  ssr: false,
  loading: () => <Skeleton className="mx-5 mb-5 h-[400px]" />,
});
const RECENT_ROWS = 8;

const providerIcon = (id, name) => (
  <ProviderIcon providerId={id} alt="" size={24} className="size-6 shrink-0 rounded-sm object-contain" fallbackText={String(name || "?").slice(0, 2).toUpperCase()} />
);

const ROW_LINK = "flex min-w-0 items-center gap-3 px-5 py-2.5 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60 sm:px-6";

function TrafficCard({ live, recent, nodeNames, period }) {
  const requests = (item) => requestsHref(period, { model: item.model, provider: item.provider });
  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <h2 className="px-5 pb-2 pt-5 text-base font-semibold sm:px-6">In flight</h2>
      {live.activeRequests.length ? (
        <ul className="divide-y divide-border">
          {live.activeRequests.map((item) => (
            <li key={`${item.provider}|${item.model}|${item.account}`} className="flex items-center gap-3 px-5 py-2.5 text-sm sm:px-6">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-chart-success" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{item.model}</span>
                <span className="block truncate text-sm text-muted-foreground">{providerLabel(item.provider, nodeNames)} · {item.account}</span>
              </span>
              <span className="font-medium tabular-nums">{item.count}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 pb-4 text-sm text-muted-foreground sm:px-6">No request is running right now.</p>
      )}
      <h3 className="border-t border-border px-5 pb-1 pt-4 text-sm font-medium text-muted-foreground sm:px-6">Just finished</h3>
      {recent.length ? (
        <ul className="divide-y divide-border">
          {recent.slice(0, RECENT_ROWS).map((item, index) => (
            <li key={`${item.timestamp}-${index}`}>
              <Link href={requests(item)} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.model}</span>
                  <span className="block truncate text-sm text-muted-foreground">{providerLabel(item.provider, nodeNames)} · {formatAgo(item.timestamp)}</span>
                </span>
                <StatusPill status={item.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 pb-5 text-sm text-muted-foreground sm:px-6">Nothing yet.</p>
      )}
    </Card>
  );
}

TrafficCard.propTypes = { live: PropTypes.object.isRequired, recent: PropTypes.array.isRequired, nodeNames: PropTypes.object.isRequired, period: PropTypes.string.isRequired };

/** Ranked by traffic, so a name opens that provider's statistics. Settings are one card up. */
function ProvidersCard({ rows, period }) {
  const totals = rows.reduce((sum, row) => ({ requests: sum.requests + row.requests, cost: sum.cost + row.cost }), { requests: 0, cost: 0 });
  const max = Math.max(1, ...rows.map((row) => row.requests));
  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <h2 className="px-5 pb-2 pt-5 text-base font-semibold sm:px-6">Traffic by provider</h2>
      {rows.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Provider</TableHead>
              <TableHead className="max-md:hidden">Share of requests</TableHead>
              <TableHead numeric>Requests</TableHead>
              <TableHead numeric className="max-sm:hidden">Tokens</TableHead>
              <TableHead numeric className="max-md:pr-5">Cost</TableHead>
              <TableHead numeric className="max-md:hidden">Last request</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="w-full max-w-0">
                  <StatisticsButton
                    entity={{ type: "provider", id: row.id === "null" ? "" : row.id, name: row.name }}
                    period={period}
                    className="flex min-w-0 items-center gap-3"
                  >
                    {providerIcon(row.id, row.name)}
                    <span className="truncate font-medium">{row.name}</span>
                    {row.failing ? <span className="shrink-0 text-sm text-destructive max-sm:hidden"><span>{row.failing}</span>{" "}<span>failing</span></span> : null}
                  </StatisticsButton>
                </TableCell>
                <TableCell className="max-md:hidden">
                  <span className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span aria-hidden className="h-1.5 w-28 overflow-hidden rounded-full bg-secondary">
                      <span className="block h-full rounded-full bg-chip-requests" style={{ width: `${Math.max(2, (row.requests / max) * 100)}%` }} />
                    </span>
                    <span className="w-10 text-right tabular-nums">{formatPercent(row.requests, totals.requests)}</span>
                  </span>
                </TableCell>
                <TableCell numeric><RequestCount value={row.requests} href={requestsHref(period, { provider: row.id })} /></TableCell>
                <TableCell numeric className="text-muted-foreground max-sm:hidden">{formatCompact(row.tokens)}</TableCell>
                <TableCell numeric className="font-semibold max-md:pr-5">{formatMoney(row.cost)}</TableCell>
                <TableCell numeric className="text-muted-foreground max-md:hidden">{formatAgo(row.lastUsed)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="px-5 pb-8 pt-3 text-sm text-muted-foreground sm:px-6">No requests in this period.</p>
      )}
    </Card>
  );
}

ProvidersCard.propTypes = { rows: PropTypes.array.isRequired, period: PropTypes.string.isRequired };

function ProviderAccountsCard({ rows }) {
  const shellPath = useShellPath();
  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5 sm:px-6">
        <h2 className="text-base font-semibold">Provider accounts</h2>
        <Button asChild variant="outline" size="sm"><Link href={shellPath("/dashboard/providers")}>Manage</Link></Button>
      </div>
      {rows.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Account</TableHead>
              <TableHead className="max-sm:pr-5">Status</TableHead>
              <TableHead numeric className="max-sm:hidden">Requests</TableHead>
              <TableHead numeric className="max-md:hidden">Tokens</TableHead>
              <TableHead numeric className="max-sm:hidden">Cost</TableHead>
              <TableHead numeric className="max-md:hidden">Last request</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const state = CONNECTION_STATES[row.state];
              const label = (
                <>
                  {providerIcon(row.providerId, row.providerName)}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.name}</span>
                    <span className="block truncate text-sm text-muted-foreground" title={row.lastError || undefined}>
                      {row.state === "failing" && row.lastError ? row.lastError : row.providerName}
                    </span>
                  </span>
                </>
              );
              return (
                <TableRow key={row.id}>
                  <TableCell className="w-full max-w-0">
                    {row.removed ? <span className="flex min-w-0 items-center gap-3">{label}</span> : (
                      <Link href={shellPath(`/dashboard/providers/${row.providerId}`)} className="flex min-w-0 items-center gap-3 rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 hover:[&_.font-medium]:underline">
                        {label}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="max-sm:pr-5">
                    <span className={cn("inline-flex items-center gap-2 text-sm font-medium", state.text)}>
                      <span aria-hidden className={cn("size-2 rounded-full", state.dot)} />
                      {row.removed ? "Removed" : state.label}
                    </span>
                  </TableCell>
                  <TableCell numeric className="max-sm:hidden">{formatCount(row.requests)}</TableCell>
                  <TableCell numeric className="text-muted-foreground max-md:hidden">{formatCompact(row.tokens)}</TableCell>
                  <TableCell numeric className="font-semibold max-sm:hidden">{formatMoney(row.cost)}</TableCell>
                  <TableCell numeric className="text-muted-foreground max-md:hidden">{formatAgo(row.lastUsed)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <p className="px-5 pb-8 pt-3 text-sm text-muted-foreground sm:px-6">No provider account is connected yet.</p>
      )}
    </Card>
  );
}

ProviderAccountsCard.propTypes = { rows: PropTypes.array.isRequired };

function Providers({ data, live }) {
  const { connections, nodeNames, stats } = data;
  const accounts = useMemo(() => accountRows(connections, stats.byAccount, nodeNames), [connections, stats, nodeNames]);
  const providers = useMemo(() => providerRows(stats.byProvider, accounts, nodeNames), [stats, accounts, nodeNames]);
  // Keyed on names so the 30 s refresh does not hand the map a new list and reset it.
  const targetsKey = JSON.stringify(
    [...new Set(connections.filter((item) => item.isActive !== false && item.provider).map((item) => item.provider))]
      .map((provider) => ({ provider, name: providerLabel(provider, nodeNames) })),
  );
  const targets = useMemo(() => JSON.parse(targetsKey), [targetsKey]);
  const failingProviders = useMemo(() => {
    const usable = new Set(accounts.filter((row) => row.state !== "failing" && row.state !== "disabled").map((row) => row.providerId));
    const down = targets.map((target) => target.provider).filter((id) => !usable.has(id));
    return live.errorProvider ? [...down, live.errorProvider] : down;
  }, [accounts, targets, live.errorProvider]);
  // The server hands these over in insertion order, not by time.
  const recent = [...(live.recentRequests || stats.recentRequests || [])].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const count = (state) => accounts.filter((row) => row.state === state && !row.removed).length;
  const failing = count("failing");
  const unchecked = count("unchecked");

  return (
    <>
      <div className="tile-grid grid-cols-2 xl:grid-cols-4">
        <StatTile label="Failing accounts" value={formatCount(failing)} sub={failing ? "Listed first below" : "None right now"} />
        <StatTile label="Healthy accounts" value={formatCount(count("healthy"))} sub={unchecked ? <><span>{unchecked}</span>{" "}<span>not checked yet</span></> : "All checked"} />
        <StatTile label="Connected accounts" value={formatCount(connections.length)} sub={<><span>{count("disabled")}</span>{" "}<span>turned off</span></>} />
        <StatTile label="Providers in use" value={formatCount(targets.length)} sub={<><span>{providers.length}</span>{" "}<span>had requests</span></>} />
      </div>
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden py-0">
          <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5 sm:px-6">
            <h2 className="text-base font-semibold">Live routing</h2>
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <span aria-hidden className={cn("size-2 rounded-full", live.connected ? "bg-chart-success" : "bg-input")} />
              {live.connected ? "Live" : "Connecting"}
            </span>
          </div>
          {targets.length ? (
            <ProviderTopology providers={targets} activeProviders={live.activeProviders} failingProviders={failingProviders} />
          ) : (
            <p className="px-5 pb-8 pt-3 text-sm text-muted-foreground sm:px-6">Connect a provider to see where requests go.</p>
          )}
        </Card>
        <TrafficCard live={live} recent={recent} nodeNames={nodeNames} period={data.period} />
      </div>
      <ProviderAccountsCard rows={accounts} />
      <ProvidersCard rows={providers} period={data.period} />
    </>
  );
}

Providers.propTypes = { data: PropTypes.object.isRequired, live: PropTypes.object.isRequired };

export default function ProviderActivityTab({ activity, live }) {
  return (
    <ActivityState activity={activity}>
      {activity.data ? <Providers data={activity.data} live={live} /> : null}
    </ActivityState>
  );
}

ProviderActivityTab.propTypes = { activity: PropTypes.object.isRequired, live: PropTypes.object.isRequired };
