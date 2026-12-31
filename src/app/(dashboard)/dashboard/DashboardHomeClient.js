"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChartColumn, ChevronRight, Image as ImageIcon, Wallet } from "lucide-react";

import MonthSpendChart from "@/shared/components/MonthSpendChart";
import RequestActivity from "@/shared/components/RequestActivity";
import SegmentedControl from "@/shared/components/SegmentedControl";
import TrafficFlow from "@/shared/components/TrafficFlow";
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { useImageModels } from "@/shared/hooks/usePlaygroundData";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { useSpendAlerts } from "@/shared/hooks/useSpendAlerts";
import { useStoredFlag } from "@/shared/hooks/useStoredFlag";
import { buildMonthSpend } from "@/shared/utils/monthSpend";
import { normalizeUsageChartPoints } from "@/shared/utils/usageChart";
import { notify } from "@/store/notificationStore";
import ConnectGuide from "./components/ConnectGuide";
import { RecentChanges, RequestStrip } from "./components/HomeAside";
import { KeysSummary, RecentCallsPanel, SummaryCard, TopModelsPanel } from "./components/HomeSections";
import SetupSteps from "./components/SetupSteps";
import { fetchJson, formatCents, formatCount, formatUsd } from "./components/format";

const FIRST_CALL_POLL_MS = 5000;
const RECENT_SHOWN = 8;
const MODELS_SHOWN = 5;
const STRIP_DAYS = 30;
const RANGES = [
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
];
const statsUrl = (period) => `/api/usage/stats?period=${period}&activityOffset=${-new Date().getTimezoneOffset()}`;

const COLUMNS = "grid min-w-0 gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_17rem]";

function HomeSkeleton() {
  return (
    <div className={COLUMNS} role="status" aria-label="Loading your account">
      <div className="grid gap-10">
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-36 rounded-lg" />)}
        </div>
      </div>
      <Skeleton className="h-96 rounded-lg" />
    </div>
  );
}

function hasTraffic(points) {
  return points.some((point) => Number(point.requests) > 0);
}

/** How long the balance lasts at the pace of the last full week. */
function Runway({ balanceCents, perDay, isAdmin }) {
  if (balanceCents <= 0) return <span>{isAdmin ? "Administrator keys keep working" : "Calls are refused until you top up"}</span>;
  if (!perDay) return <span>Charged per call at published rates</span>;
  const days = Math.floor(balanceCents / 100 / perDay);
  if (days < 1) return <span>Less than a day at this pace</span>;
  if (days > 365) return <span>Over a year at this pace</span>;
  return <><span>About</span> {days} <span>days at this pace</span></>;
}

function greetingFor(hour) {
  if (hour >= 5 && hour < 12) return "Good morning,";
  if (hour >= 12 && hour < 18) return "Good afternoon,";
  return "Good evening,";
}

/** Who is signed in and how today is going, before anything else. */
function Welcome({ name, today, href }) {
  const calls = Number(today?.requests) || 0;
  return (
    <div>
      <p className="font-display text-xl leading-7">
        <span>{greetingFor(new Date().getHours())}</span> <span data-i18n-skip="true">{name}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        {calls ? (
          <Link href={href} className="touch-target rounded-sm underline decoration-input underline-offset-4 outline-none hover:text-foreground hover:decoration-current focus-visible:ring-[3px] focus-visible:ring-ring/60">
            <span>{formatCount(calls)}</span> <span>{calls === 1 ? "call today, costing" : "calls today, costing"}</span> <span>{formatUsd(today.cost)}</span>
          </Link>
        ) : today ? "No calls yet today." : "Here is how your account is doing."}
      </p>
    </div>
  );
}

export default function DashboardHomeClient() {
  const shellPath = useShellPath();
  const { account } = useAuthStatus();
  const images = useImageModels();
  const { alerts } = useSpendAlerts();
  const [stats, setStats] = useState(null);
  const [changingRange, setChangingRange] = useState(false);
  const rangeRequest = useRef(null);
  const [points, setPoints] = useState(null);
  const [keys, setKeys] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [recentCalls, setRecentCalls] = useState([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [guideChoice, setGuideChoice] = useStoredFlag("router2k.home.guide");
  const [setupDismissed, setSetupDismissed] = useStoredFlag("router2k.home.setupDismissed");

  // Always the signed-in account's own traffic, for administrators too: figures
  // for the whole system belong to /admin, which asks for that scope explicitly.
  const load = useCallback(async (signal) => {
    const [statsResult, chartResult, keysResult, walletResult, recentResult] = await Promise.allSettled([
      fetchJson(statsUrl("7d"), { signal }),
      fetchJson("/api/usage/chart?period=60d", { signal }),
      fetchJson("/api/keys", { signal }),
      fetchJson("/api/account/wallet?limit=5", { signal }),
      fetchJson(`/api/usage/request-details?pageSize=${RECENT_SHOWN}`, { signal }),
    ]);
    if (signal?.aborted) return;
    if (statsResult.status === "fulfilled") setStats({ ...statsResult.value, period: "7d" });
    if (chartResult.status === "fulfilled") setPoints(normalizeUsageChartPoints(chartResult.value));
    if (keysResult.status === "fulfilled") setKeys(Array.isArray(keysResult.value.keys) ? keysResult.value.keys : []);
    if (walletResult.status === "fulfilled") {
      setWallet({ balanceCents: Number(walletResult.value.balanceCents) || 0, entries: walletResult.value.entries || [] });
    }
    if (recentResult.status === "fulfilled") setRecentCalls(recentResult.value.details || []);
    setFailed([statsResult, chartResult, keysResult, walletResult, recentResult].some((result) => result.status === "rejected"));
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => load(controller.signal));
    return () => {
      controller.abort();
      rangeRequest.current?.abort();
    };
  }, [load]);

  const changeRange = async (period) => {
    rangeRequest.current?.abort();
    const controller = new AbortController();
    rangeRequest.current = controller;
    setChangingRange(true);
    try {
      const report = await fetchJson(statsUrl(period), { signal: controller.signal });
      if (!controller.signal.aborted) setStats({ ...report, period });
    } catch {
      if (!controller.signal.aborted) notify.error("Usage did not load");
    } finally {
      if (!controller.signal.aborted) setChangingRange(false);
    }
  };

  // Without the keys or the chart a new account can't be told from a failed request.
  const isNew = Boolean(keys && points) && !hasTraffic(points);
  const waitingForCall = isNew && keys.length > 0;

  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; }, [load]);
  useEffect(() => {
    if (!waitingForCall) return undefined;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const next = await fetchJson("/api/usage/stats?period=24h").catch(() => null);
      if (!(Number(next?.totalRequests) > 0)) return;
      clearInterval(timer);
      await loadRef.current();
      notify.success("Your first call went through");
    }, FIRST_CALL_POLL_MS);
    return () => clearInterval(timer);
  }, [waitingForCall]);

  const month = useMemo(() => (points ? buildMonthSpend(points) : null), [points]);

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

  if (loading) return <HomeSkeleton />;

  const isAdmin = account?.role === "admin";
  const billingHref = shellPath("/dashboard/billing");
  const keysHref = shellPath("/dashboard/api-keys");
  const usageHref = shellPath("/dashboard/usage");
  const logsHref = "/dashboard/logs";
  const guideOpen = guideChoice ?? isNew;
  const showGuide = () => {
    setGuideChoice(true);
    requestAnimationFrame(() => document.getElementById("connect")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const steps = keys && points && wallet ? [
    { id: "key", title: "Create a key", body: "Your app signs in with it.", done: keys.length > 0, action: "Create one here", onSelect: showGuide },
    { id: "credit", title: "Add credit", body: "Each call is paid from your balance.", done: wallet.balanceCents > 0 || isAdmin, action: "Top up", href: billingHref },
    { id: "call", title: "Make your first call", body: "Connect an app, or send a test message from the guide.", done: !isNew, action: "Show the guide", onSelect: showGuide },
    { id: "limit", title: "Limit a key", body: "It stops at an amount you choose, and your other keys keep working.", done: keys.some((key) => key.limit || key.expiresAt), optional: true, action: "Open API keys", href: keysHref },
    { id: "try", title: "Compare models", body: "Talk to any published model in the playground before you wire it in.", done: false, optional: true, action: "Open the playground", href: "/dashboard/playground" },
  ] : [];
  const setupOpen = steps.some((step) => !step.optional && !step.done);
  const showSetup = steps.length > 0 && !setupDismissed && (setupOpen || !steps[3].done);

  const monthCalls = month ? points.slice(-month.day).reduce((sum, point) => sum + (Number(point.requests) || 0), 0) : 0;
  const budgetUsd = alerts?.monthlyBudgetCents ? alerts.monthlyBudgetCents / 100 : null;

  return (
    <div className={COLUMNS}>
      <div className="flex min-w-0 flex-col gap-10">
        {failed ? (
          <Alert variant="warning">
            <AlertTitle>Some figures did not load</AlertTitle>
            <AlertDescription>
              <p>What you see may be incomplete.</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => load()}>Try again</Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {account?.displayName || account?.user?.username ? (
          <Welcome name={account.user?.username || account.displayName} today={points?.at(-1)} href={`${logsHref}?period=today`} />
        ) : null}

        <ConnectGuide keys={keys || []} open={guideOpen} onOpenChange={setGuideChoice} onChanged={load} />

        {month ? (
          <section aria-labelledby="month" className="min-w-0">
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <p className="font-display text-xl leading-7">{formatUsd(month.spent)}</p>
                <h2 id="month" className="text-sm text-muted-foreground">Spent this month</h2>
              </div>
              <div className="flex items-end gap-6">
                {month.day < month.days ? (
                  <div className="text-right max-sm:hidden">
                    <p className="text-sm font-semibold text-forecast-foreground">{formatUsd(month.forecast)}</p>
                    <p className="text-sm text-muted-foreground">by the end of it</p>
                  </div>
                ) : null}
                <Button asChild variant="outline" size="sm"><Link href={usageHref}>Usage details<ChevronRight /></Link></Button>
              </div>
            </div>
            <MonthSpendChart data={month} budgetUsd={budgetUsd} />
          </section>
        ) : null}

        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <SummaryCard tint="bg-tint-blue" icon={<ChartColumn aria-hidden className="size-4 text-icon-blue" />} title="Usage" hint="Calls this month" value={formatCount(monthCalls)} href={usageHref}>
            {month?.perDay ? <>{formatUsd(month.perDay)} <span>a day lately</span></> : <span>No spend in the last week</span>}
          </SummaryCard>
          <KeysSummary keys={keys || []} href={keysHref} />
          <SummaryCard tint="bg-tint-orange" icon={<Wallet aria-hidden className="size-4 text-icon-orange" />} title="Billing" hint="Your balance" value={wallet ? formatCents(wallet.balanceCents) : "—"} href={billingHref}>
            {wallet ? <Runway balanceCents={wallet.balanceCents} perDay={month?.perDay || 0} isAdmin={isAdmin} /> : <span>It did not load</span>}
          </SummaryCard>
        </div>

        {isNew ? null : (
          <div className="grid min-w-0 gap-4" aria-busy={changingRange}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Your traffic</h2>
              <SegmentedControl size="lg" options={RANGES} ariaLabel="Traffic period" value={stats?.period || "7d"} onChange={changeRange} />
            </div>
            {stats ? (
              <>
                <RequestActivity stats={stats} period={stats.period} periodLabel={getUsagePeriodLabel(stats.period)} />
                <TrafficFlow stats={stats} period={stats.period} periodLabel={getUsagePeriodLabel(stats.period)} />
              </>
            ) : null}
            <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <RecentCallsPanel calls={recentCalls} href={logsHref} />
              <TopModelsPanel models={topModels} href={`${usageHref}?period=${stats?.period || "7d"}`} modelHref={(name) => `${logsHref}?${new URLSearchParams({ period: stats?.period || "7d", model: name })}`} />
            </div>
          </div>
        )}
      </div>

      <aside aria-label="Account summary" className="flex min-w-0 flex-col gap-6 max-xl:grid max-xl:items-start max-xl:gap-x-10 max-xl:md:grid-cols-2 xl:[&>section:first-child]:border-t-0 xl:[&>section:first-child]:pt-0">
        {images.models.length ? (
          <Button asChild variant="outline" className="w-full justify-start">
            <Link href="/dashboard/playground?mode=image"><ImageIcon className="text-icon-teal" /><span>Create images</span><ChevronRight className="ml-auto" /></Link>
          </Button>
        ) : null}
        {showSetup ? <SetupSteps steps={steps} onDismiss={() => setSetupDismissed(true)} /> : null}
        <RequestStrip points={(points || []).slice(-STRIP_DAYS)} href={logsHref} />
        <RecentChanges entries={wallet?.entries || []} keys={keys || []} billingHref={billingHref} keysHref={keysHref} />
      </aside>
    </div>
  );
}
