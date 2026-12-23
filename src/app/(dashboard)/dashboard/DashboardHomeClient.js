"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, RefreshCw } from "lucide-react";

import { PageActions, PeriodDropdown } from "@/shared/components";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { normalizeUsageChartPoints } from "@/shared/utils/usageChart";
import { notify } from "@/store/notificationStore";
import BalancePanel from "./components/BalancePanel";
import FirstRun from "./components/FirstRun";
import QuickStartPanel from "./components/QuickStartPanel";
import { ActivityPanel, KeysPanel, RecentCallsPanel, TopModelsPanel } from "./components/HomeSections";
import { fetchJson, formatUsd } from "./components/format";

const DEFAULT_PERIOD = "7d";
const PACE_PERIOD = "7d";
const PACE_DAYS = 7;
const FIRST_CALL_POLL_MS = 5000;
const RECENT_SHOWN = 8;
const MODELS_SHOWN = 5;

const COLUMNS = "grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]";

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading your account">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)]">
        <Skeleton className="h-64 rounded-xl lg:h-[26rem]" />
        <Skeleton className="h-[26rem] rounded-xl" />
      </div>
      <div className={COLUMNS}>
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}

function hasTraffic(stats) {
  return Number(stats?.totalRequests) > 0 || stats?.recentRequests?.length > 0;
}

/** Spend over the last week and how long the balance lasts at that pace. */
function SpendPace({ balanceCents, weekCost }) {
  const perDay = weekCost / PACE_DAYS;
  const days = perDay > 0 && balanceCents > 0 ? Math.floor(balanceCents / 100 / perDay) : null;
  const rows = [
    ["Spent in the last 7 days", formatUsd(weekCost)],
    ["Average per day", formatUsd(perDay)],
    ["Lasts at this pace", days === null ? null : days > 365 ? <span>Over a year</span> : days < 1 ? <span>Less than a day</span> : <>{days} <span>days</span></>],
  ].filter(([, value]) => value !== null);

  return (
    <dl className="divide-y border-t text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 py-2.5 last:pb-0">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function DashboardHomeClient() {
  const shellPath = useShellPath();
  const { account } = useAuthStatus();
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [stats, setStats] = useState(null);
  const [points, setPoints] = useState([]);
  const [keys, setKeys] = useState(null);
  const [weekUsage, setWeekUsage] = useState(null);
  const [weekCost, setWeekCost] = useState(0);
  const [balanceCents, setBalanceCents] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Always the signed-in account's own traffic, for administrators too: figures
  // for the whole system belong to /admin, which asks for that scope explicitly.
  const load = useCallback(async (signal) => {
    const statsRequest = fetchJson(`/api/usage/stats?period=${period}`, { signal });
    const [statsResult, chartResult, keysResult, weekResult, walletResult, weekStatsResult] = await Promise.allSettled([
      statsRequest,
      fetchJson(`/api/usage/chart?period=${period}`, { signal }),
      fetchJson("/api/keys", { signal }),
      fetchJson(`/api/usage/keys?period=${PACE_PERIOD}`, { signal }),
      fetchJson("/api/account/wallet?limit=1", { signal }),
      // The balance forecast always looks at a week, whatever range is chosen.
      period === PACE_PERIOD ? statsRequest : fetchJson(`/api/usage/stats?period=${PACE_PERIOD}`, { signal }),
    ]);
    if (signal?.aborted) return;

    if (statsResult.status === "fulfilled") setStats(statsResult.value);
    if (chartResult.status === "fulfilled") setPoints(normalizeUsageChartPoints(chartResult.value));
    if (keysResult.status === "fulfilled") setKeys(Array.isArray(keysResult.value.keys) ? keysResult.value.keys : []);
    if (weekResult.status === "fulfilled") setWeekUsage(weekResult.value.keys || []);
    if (weekStatsResult.status === "fulfilled") setWeekCost(Number(weekStatsResult.value.totalCost) || 0);
    if (walletResult.status === "fulfilled") setBalanceCents(Number(walletResult.value.balanceCents) || 0);
    setFailed([statsResult, chartResult, keysResult, walletResult, weekStatsResult].some((result) => result.status === "rejected"));
    setLoading(false);
  }, [period]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Without the key list or the stats we can't tell a new account from a failed
  // request, so the first-run path only shows when both arrived.
  const firstRun = Boolean(keys && stats) && !hasTraffic(stats);
  const waitingForCall = firstRun && keys.length > 0;

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);
  useEffect(() => {
    if (!waitingForCall) return undefined;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const next = await fetchJson("/api/usage/stats?period=24h").catch(() => null);
      if (!hasTraffic(next)) return;
      clearInterval(timer);
      await loadRef.current();
      notify.success("Your first call went through");
    }, FIRST_CALL_POLL_MS);
    return () => clearInterval(timer);
  }, [waitingForCall]);

  const usageByKey = useMemo(
    () => (weekUsage ? Object.fromEntries(weekUsage.map((row) => [row.keyId, row])) : null),
    [weekUsage],
  );

  // `byModel` splits a model per provider; one row per model is what matters here.
  const topModels = useMemo(() => {
    const totals = new Map();
    for (const entry of Object.values(stats?.byModel || {})) {
      const name = String(entry.rawModel || "").trim();
      const requests = Number(entry.requests) || 0;
      if (!name || !requests) continue;
      const total = totals.get(name) || { name, requests: 0, cost: 0 };
      total.requests += requests;
      total.cost += Number(entry.cost) || 0;
      totals.set(name, total);
    }
    return [...totals.values()].sort((a, b) => b.cost - a.cost || b.requests - a.requests).slice(0, MODELS_SHOWN);
  }, [stats]);

  // The API returns these in the order they were stored, which is not always by time.
  const recentCalls = useMemo(
    () => [...(stats?.recentRequests || [])].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, RECENT_SHOWN),
    [stats],
  );

  if (loading) return <HomeSkeleton />;

  const walletHref = shellPath("/dashboard/account?tab=wallet");
  const empty = balanceCents !== null && balanceCents <= 0;
  let balanceNote = null;
  if (balanceCents === null) balanceNote = "Your balance did not load. Refresh to try again.";
  else if (empty && account?.role === "admin") balanceNote = "Administrator keys keep working without a balance.";
  else if (empty) balanceNote = "Calls are refused until you add credit.";
  else if (!weekCost) balanceNote = "Each call is charged at the model's published rate.";

  const balance = (
    <BalancePanel
      balanceCents={balanceCents}
      note={balanceNote}
      actions={
        <>
          {/* One black button per view: during first run that is "Create key". */}
          <Button asChild variant={firstRun && !keys.length ? "outline" : "default"}>
            <Link href={walletHref}>
              <Plus />
              Add credit
            </Link>
          </Button>
          {firstRun ? null : (
            <Button asChild variant="ghost">
              <Link href={walletHref}>Wallet history</Link>
            </Button>
          )}
        </>
      }
      className={firstRun ? "self-start" : undefined}
    >
      {balanceCents !== null && weekCost > 0 ? <SpendPace balanceCents={balanceCents} weekCost={weekCost} /> : null}
    </BalancePanel>
  );

  const failure = failed ? (
    <Alert variant="warning">
      <AlertTitle>Some figures did not load</AlertTitle>
      <AlertDescription>
        <p>What you see may be incomplete.</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={refresh} disabled={refreshing}>Try again</Button>
      </AlertDescription>
    </Alert>
  ) : null;

  if (firstRun) {
    return (
      <div className="flex min-w-0 flex-col gap-6">
        {failure}
        <div className={COLUMNS}>
          <FirstRun keys={keys} onKeyCreated={load} />
          {balance}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageActions>
        <PeriodDropdown value={period} onChange={setPeriod} disabled={refreshing} />
        <Button variant="outline" size="icon" onClick={refresh} disabled={refreshing} aria-label="Refresh" title="Refresh">
          <RefreshCw className={refreshing ? "animate-spin" : undefined} />
        </Button>
      </PageActions>

      {failure}

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)]">
        {balance}
        <section aria-labelledby="connect" className="min-w-0 rounded-xl border bg-card p-5 sm:p-6">
          <h2 id="connect" className="mb-5 text-base font-semibold">Connect an app</h2>
          <QuickStartPanel keys={keys || []} />
        </section>
      </div>

      <div className={COLUMNS}>
        <ActivityPanel stats={stats} points={points} />
        <KeysPanel keys={keys || []} usage={usageByKey} href={shellPath("/dashboard/api-keys")} />
      </div>

      <div className={COLUMNS}>
        <RecentCallsPanel requests={recentCalls} href={shellPath("/dashboard/usage?tab=details")} />
        <TopModelsPanel models={topModels} href={shellPath("/dashboard/usage")} />
      </div>
    </div>
  );
}
