"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";

import PeriodDropdown from "@/shared/components/PeriodDropdown";
import RequestActivity from "@/shared/components/RequestActivity";
import TrafficFlow from "@/shared/components/TrafficFlow";
import { PageActions } from "@/shared/components/shell/PageTitle";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { cn } from "@/shared/utils/cn";
import { summarizeProviderHealth } from "@/shared/utils/providerHealth";
import { normalizeUsageChartPoints } from "@/shared/utils/usageChart";
import AttentionList from "./components/AttentionList";
import { BalancesSection, ConnectionsSection } from "./components/OverviewAside";
import RecentFailures from "./components/RecentFailures";
import TopLists from "./components/TopLists";
import TrafficPanel from "./components/TrafficPanel";
import { buildAttention } from "./components/attention";

const DEFAULT_PERIOD = "24h";

async function fetchJson(path, signal) {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

const list = (result, field) => (result.status === "fulfilled" && Array.isArray(result.value?.[field]) ? result.value[field] : null);

const COLUMNS = "grid min-w-0 gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_18rem]";

function OverviewSkeleton() {
  return (
    <div className={COLUMNS} role="status" aria-label="Loading overview">
      <div className="grid gap-10">
        <Skeleton className="h-[26rem] rounded-lg" />
        <div className="grid gap-3 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-72 rounded-lg" />)}
        </div>
      </div>
      <Skeleton className="h-96 rounded-lg" />
    </div>
  );
}

export default function AdminDashboardClient() {
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (signal) => {
    setRefreshing(true);
    const usage = `period=${period}&scope=system`;
    const [stats, chart, users, providers, keys, errors, limited] = await Promise.allSettled([
      fetchJson(`/api/usage/stats?${usage}&activityOffset=${-new Date().getTimezoneOffset()}`, signal),
      fetchJson(`/api/usage/chart?${usage}`, signal),
      fetchJson("/api/users", signal),
      fetchJson("/api/providers", signal),
      fetchJson("/api/keys", signal),
      fetchJson(`/api/usage/request-logs?period=${period}&status=error&pageSize=100`, signal),
      fetchJson(`/api/usage/request-logs?period=${period}&status=rate_limited&pageSize=10`, signal),
    ]);
    if (signal?.aborted) return;
    const errorLogs = list(errors, "logs");
    setData({
      period,
      stats: stats.status === "fulfilled" ? stats.value : null,
      points: chart.status === "fulfilled" ? normalizeUsageChartPoints(chart.value) : [],
      usageFailed: stats.status === "rejected" || chart.status === "rejected",
      users: list(users, "users"),
      connections: list(providers, "connections"),
      keys: list(keys, "keys"),
      errorLogs,
      failures: errorLogs && [...errorLogs, ...(list(limited, "logs") || [])].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    });
    setRefreshing(false);
  }, [period]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => load(controller.signal), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  // Labels follow the figures on screen, not a period that is still loading.
  const periodLabel = getUsagePeriodLabel(data?.period || period);
  const attention = useMemo(
    () => (data ? buildAttention({ connections: data.connections, users: data.users, keys: data.keys, failures: data.errorLogs, period: data.period, periodLabel }) : null),
    [data, periodLabel],
  );

  return (
    <div className="min-w-0">
      <PageActions>
        <PeriodDropdown value={period} onChange={setPeriod} />
        <Button variant="outline" size="icon" onClick={() => load()} disabled={refreshing} aria-label="Refresh overview" title="Refresh">
          <RefreshCw className={cn(refreshing && "animate-spin")} />
        </Button>
      </PageActions>

      {!data ? <OverviewSkeleton /> : (
        <div className={COLUMNS}>
          <div className="flex min-w-0 flex-col gap-10">
            {data.usageFailed ? (
              <Alert variant="destructive">
                <AlertTitle>Usage did not load</AlertTitle>
                <AlertDescription>
                  <p>Traffic, spend and rankings are missing or incomplete.</p>
                  <Button variant="outline" size="sm" className="mt-1" onClick={() => load()}>Try again</Button>
                </AlertDescription>
              </Alert>
            ) : null}
            {data.stats ? (
              <>
                <TrafficPanel stats={data.stats} points={data.points} period={data.period} periodLabel={periodLabel} />
                <div className="grid min-w-0 gap-4">
                  <RequestActivity stats={data.stats} system period={data.period} periodLabel={periodLabel} />
                  <TrafficFlow stats={data.stats} system period={data.period} periodLabel={periodLabel} />
                </div>
                <TopLists stats={data.stats} period={data.period} periodLabel={periodLabel} />
              </>
            ) : null}
            <RecentFailures failures={data.failures} byStatus={data.stats?.byStatus} period={data.period} periodLabel={periodLabel} />
          </div>
          <aside aria-label="System status" className="flex min-w-0 flex-col gap-6 max-xl:order-first max-xl:grid max-xl:items-start max-xl:gap-x-10 max-xl:md:grid-cols-2 max-xl:[&>section:first-child]:md:col-span-2">
            <AttentionList
              items={attention.items}
              unchecked={attention.unchecked}
              connectedCount={summarizeProviderHealth(data.connections).connected}
              accountCount={(data.users || []).filter((user) => user.isActive).length}
            />
            <ConnectionsSection connections={data.connections} />
            <BalancesSection users={data.users} />
          </aside>
        </div>
      )}
    </div>
  );
}
