"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, RefreshCw } from "lucide-react";

import { EmptyState, MiniSparkline, PageHeader, PeriodDropdown, StatTile, StatusPill } from "@/shared/components";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";

import { USAGE_PERIODS } from "@/shared/constants/usagePeriods";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { normalizeUsageChartPoints, usageChartHasData } from "@/shared/utils/usageChart";
import { CHART_COLORS, CHART_RAMP } from "@/shared/utils/chartTheme";
import QuickStartPanel from "./components/QuickStartPanel";
import TrafficTrendChart, { TREND_METRICS } from "./components/TrafficTrendChart";

const STATUS_META = {
  success: { label: "Successful", color: CHART_COLORS.cost },
  error: { label: "Failed", color: CHART_COLORS.danger },
  rate_limited: { label: "Rate limited", color: CHART_COLORS.requests },
  other: { label: "Other", color: CHART_COLORS.info },
};

const DEFAULT_PERIOD = "24h";
const CHART_HEIGHT = 260;

const compactNumber = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const plainNumber = new Intl.NumberFormat("en");

function formatNumber(value) {
  return compactNumber.format(Number(value) || 0);
}
function formatExact(value) {
  return plainNumber.format(Number(value) || 0);
}
function formatCurrency(value) {
  const amount = Number(value) || 0;
  return `$${amount.toFixed(amount > 0 && amount < 0.01 ? 4 : 2)}`;
}
function formatPercent(value) {
  if (!Number.isFinite(value)) return "0%";
  return `${value.toFixed(value >= 10 ? 0 : 1)}%`;
}
function formatTimeAgo(timestamp) {
  const value = new Date(timestamp).getTime();
  if (!Number.isFinite(value)) return "—";
  const seconds = Math.max(0, Math.floor((Date.now() - value) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

async function fetchJson(path, signal) {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

function isRequestOk(status) {
  const value = String(status ?? "").trim().toLowerCase();
  return value === "" || value === "ok" || value === "200" || value.includes("success");
}

/** Card header with a bottom hairline; title is Inter `text-sm font-semibold`. */
function SectionHeader({ title, description, action }) {
  return (
    <CardHeader className="border-b py-3 [.border-b]:pb-3">
      <CardTitle>{title}</CardTitle>
      {description ? <CardDescription className="text-xs">{description}</CardDescription> : null}
      {action ? <CardAction>{action}</CardAction> : null}
    </CardHeader>
  );
}

/** Geometry-matched loading state: quick-start bar, toolbar, tiles, chart, bottom grid. */
function DashboardSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-6 pb-8" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-[46px] w-full rounded-lg" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="size-8" />
        </div>
      </div>
      <div className="tile-grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className={cn("flex flex-col gap-2 p-4 sm:p-5", index === 4 && "sm:col-span-2 xl:col-span-1")}
          >
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="mt-1 h-10 w-full" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="px-4 py-4 sm:px-5">
          <Skeleton className="w-full" style={{ height: CHART_HEIGHT }} />
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <div className="rounded-lg border bg-card">
          <div className="border-b px-4 py-3 sm:px-5">
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="flex flex-col gap-3 p-4 sm:px-5">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-6 w-full" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-56 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardHomeClient() {
  const router = useRouter();
  const shellPath = useShellPath();
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [stats, setStats] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  // `null` = wallet not available for this account (request failed), so the
  // balance tile is hidden rather than showing a made-up $0.00.
  const [balanceCents, setBalanceCents] = useState(null);
  const [trendMetric, setTrendMetric] = useState("tokens");

  // Always the signed-in account's own traffic. This used to read a view-mode
  // flag from /api/auth/status and silently switch to `scope=system` for an
  // administrator, so the *user* dashboard reported whole-host numbers under
  // labels like "Account balance". System-wide figures belong to /admin, which
  // asks for that scope explicitly.
  const fetchDashboardData = useCallback(async (signal) => {
    const results = await Promise.allSettled([
      fetchJson(`/api/usage/stats?period=${period}`, signal),
      fetchJson(`/api/usage/chart?period=${period}`, signal),
      fetchJson("/api/keys", signal),
      fetchJson("/api/account/wallet", signal),
    ]);

    if (signal?.aborted) return;

    const [statsResult, chartResult, keysResult, walletResult] = results;
    if (statsResult.status === "fulfilled") setStats(statsResult.value);
    if (chartResult.status === "fulfilled") {
      setChartData(normalizeUsageChartPoints(chartResult.value));
    }
    if (keysResult.status === "fulfilled") {
      setKeys(Array.isArray(keysResult.value?.keys) ? keysResult.value.keys : []);
    }
    if (walletResult.status === "fulfilled") {
      const cents = Number(walletResult.value?.balanceCents);
      setBalanceCents(Number.isFinite(cents) ? cents : 0);
    }

    const usageFailed =
      statsResult.status === "rejected" ||
      chartResult.status === "rejected";
    setError(usageFailed ? "Your usage data could not be loaded. Try refreshing this page." : "");
    setLoading(false);
  }, [period]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchDashboardData();
    } finally {
      setRefreshing(false);
    }
  }, [fetchDashboardData]);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => fetchDashboardData(controller.signal), 0);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [fetchDashboardData]);

  // ----- Derived values (all follow the selected period except balance) -----
  const filteredRequests = Number(stats?.totalRequests || 0);
  const filteredPromptTokens = Number(stats?.totalPromptTokens || 0);
  const filteredCompletionTokens = Number(stats?.totalCompletionTokens || 0);
  const filteredCachedTokens = Number(stats?.totalCachedTokens || 0);
  const filteredTokens = filteredPromptTokens + filteredCompletionTokens;
  const filteredCost = Number(stats?.totalCost || 0);
  const hasBalance = balanceCents !== null;
  const balance = (balanceCents || 0) / 100;

  // `byModel` is keyed by model and provider; the headline counts each model once.
  const modelsByRequests = useMemo(() => {
    const totals = new Map();
    for (const model of Object.values(stats?.byModel || {})) {
      const name = String(model.rawModel || "").trim();
      const requests = Number(model.requests) || 0;
      if (!name || requests <= 0) continue;
      totals.set(name, (totals.get(name) || 0) + requests);
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  }, [stats]);
  const activeModels = modelsByRequests.length;
  const topModelName = modelsByRequests[0]?.[0] || "";

  const cacheRate = filteredPromptTokens ? filteredCachedTokens / filteredPromptTokens : 0;

  // Sparkline points — real per-bucket series only.
  const costSpark = chartData.map((p) => p.cost);
  const requestsSpark = chartData.map((p) => p.requests);
  const tokensSpark = chartData.map((p) => p.tokens);
  const chartHasData = usageChartHasData(chartData);

  // Outcome
  const outcomeData = useMemo(
    () => Object.entries(STATUS_META)
      .map(([id, meta]) => ({
        id,
        name: meta.label,
        color: meta.color,
        value: Number(stats?.byStatus?.[id]) || 0,
      }))
      .filter((entry) => entry.value > 0),
    [stats],
  );
  const outcomeTotal = outcomeData.reduce((sum, entry) => sum + entry.value, 0);
  const successfulRequests = outcomeData.find((entry) => entry.id === "success")?.value || 0;
  const failedRequests = outcomeTotal - successfulRequests;
  const successRate = outcomeTotal ? successfulRequests / outcomeTotal : 0;

  // Top models — ranked by spend, with request counts shown alongside. The bar
  // length tracks the leading spend so every row reads against the same scale.
  const modelData = useMemo(() => {
    return Object.values(stats?.byModel || {})
      .map((model) => ({
        name: model.rawModel || "Unknown model",
        provider: model.provider || "",
        requests: Number(model.requests) || 0,
        cost: Number(model.cost) || 0,
      }))
      .filter((model) => model.requests > 0)
      .sort((a, b) => (b.cost - a.cost) || (b.requests - a.requests))
      .slice(0, 6);
  }, [stats]);
  const modelTopCost = modelData.reduce((max, model) => Math.max(max, model.cost), 0);
  const modelTopRequests = modelData.reduce((max, model) => Math.max(max, model.requests), 0);

  // Recent requests
  const recentRequests = useMemo(() => {
    const rows = Array.isArray(stats?.recentRequests) ? stats.recentRequests : [];
    return rows.slice(0, 8);
  }, [stats]);

  // Primary API key for the quick-start panel
  const primaryKey = keys.find((key) => key.isActive)?.key || keys[0]?.key || "";
  const isNewUser = keys.length === 0 && filteredRequests === 0 && recentRequests.length === 0;
  const periodLabel = USAGE_PERIODS.find((item) => item.value === period)?.label || period;

  const usageHref = shellPath("/dashboard/usage");
  const historyHref = shellPath("/dashboard/usage?tab=details");
  const walletHref = shellPath("/dashboard/account?tab=wallet");
  const apiKeysHref = shellPath("/dashboard/api-keys");

  if (loading && !stats) return <DashboardSkeleton />;

  return (
    <div className="flex min-w-0 flex-col gap-6 pb-8">
      <QuickStartPanel apiKey={primaryKey} isNewUser={isNewUser} />

      {error ? (
        <div
          role="status"
          className="rounded-lg border border-warning/25 bg-warning/10 px-4 py-3 text-sm text-foreground"
        >
          {error}
        </div>
      ) : null}

      <section aria-labelledby="dashboard-stats" className="flex min-w-0 flex-col gap-4">
        <PageHeader
          id="dashboard-stats"
          title="Overview"
          description={`Your traffic · ${periodLabel}`}
          actions={
            <>
              <Button asChild variant="ghost" size="sm" className="gap-1.5">
                <Link href={usageHref}>
                  Usage analytics
                  <ArrowRight />
                </Link>
              </Button>
              <PeriodDropdown value={period} onChange={setPeriod} disabled={refreshing} />
              <Button
                variant="outline"
                size="icon-sm"
                onClick={handleRefresh}
                disabled={refreshing}
                aria-label="Refresh dashboard"
                title="Refresh dashboard"
              >
                <RefreshCw className={refreshing ? "animate-spin" : ""} />
              </Button>
            </>
          }
        />

        <div
          className={cn(
            "tile-grid grid-cols-1 sm:grid-cols-2",
            hasBalance ? "xl:grid-cols-5" : "xl:grid-cols-4",
          )}
        >
          <StatTile
            chip="requests"
            label="Requests"
            value={formatExact(filteredRequests)}
            href={historyHref}
            sub={
              outcomeTotal
                ? `${formatPercent(successRate * 100)} ok · ${formatExact(failedRequests)} failed`
                : "No requests in this period"
            }
            chart={
              <MiniSparkline
                points={requestsSpark}
                color={CHART_COLORS.requests}
                fill={CHART_COLORS.requests}
                fillOpacity={0.18}
              />
            }
          />
          <StatTile
            chip="tokens"
            label="Tokens"
            value={formatNumber(filteredTokens)}
            sub={`${formatNumber(filteredPromptTokens)} in · ${formatNumber(filteredCompletionTokens)} out · ${formatPercent(cacheRate * 100)} cached`}
            chart={
              <MiniSparkline
                points={tokensSpark}
                color={CHART_COLORS.tokens}
                fill={CHART_COLORS.tokens}
                fillOpacity={0.18}
              />
            }
          />
          <StatTile
            chip="cost"
            label="Est. spend"
            value={formatCurrency(filteredCost)}
            sub="Estimated from model pricing"
            chart={
              <MiniSparkline
                points={costSpark}
                color={CHART_COLORS.cost}
                fill={CHART_COLORS.cost}
                fillOpacity={0.18}
              />
            }
          />
          <StatTile
            chip="info"
            label="Active models"
            value={formatExact(activeModels)}
            sub={
              topModelName ? (
                <span className="flex min-w-0 items-center gap-1">
                  Top:
                  <span className="truncate font-mono text-foreground" title={topModelName}>
                    {topModelName}
                  </span>
                </span>
              ) : (
                "No model traffic yet"
              )
            }
          />
          {hasBalance ? (
            <StatTile
              chip="cost"
              label="Balance"
              value={formatCurrency(balance)}
              meta="Current"
              sub="Available account credit"
              className="sm:col-span-2 xl:col-span-1"
              action={
                <Button asChild variant="outline" size="xs" className="-my-1">
                  <Link href={walletHref}>
                    <Plus />
                    Add credit
                  </Link>
                </Button>
              }
            />
          ) : null}
        </div>
      </section>

      <Card className="min-w-0 gap-0 overflow-hidden py-0">
        <SectionHeader
          title="Traffic trend"
          description={periodLabel}
          action={
            <Tabs value={trendMetric} onValueChange={setTrendMetric} className="gap-0">
              <TabsList className="h-8" aria-label="Chart metric">
                {TREND_METRICS.map((item) => (
                  <TabsTrigger key={item.value} value={item.value} className="px-2.5 text-xs">
                    {item.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
        />
        <div
          className="min-w-0 px-2 pb-3 pt-4 sm:px-4"
          role="img"
          aria-label={`${TREND_METRICS.find((m) => m.value === trendMetric)?.label} over ${periodLabel.toLowerCase()}`}
        >
          {chartHasData ? (
            <TrafficTrendChart data={chartData} metric={trendMetric} height={CHART_HEIGHT} />
          ) : (
            <EmptyState
              compact
              icon="monitoring"
              title="No traffic in this period"
              description="Send a request to your gateway endpoint and the trend appears here."
              className="min-h-[260px]"
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href={apiKeysHref}>Manage API keys</Link>
                </Button>
              }
            />
          )}
        </div>
      </Card>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden py-0">
          <SectionHeader
            title="Live requests"
            description="Most recent requests through your keys"
            action={
              <Button asChild variant="ghost" size="sm" className="gap-1.5">
                <Link href={historyHref}>
                  History
                  <ArrowRight />
                </Link>
              </Button>
            }
          />
          {recentRequests.length ? (
            <Table className="min-w-[600px] text-xs">
              <TableCaption className="sr-only">Most recent requests</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4 sm:pl-5">Model</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead numeric>Tokens in / out</TableHead>
                  <TableHead numeric className="pr-4 sm:pr-5">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentRequests.map((request, index) => {
                  const ok = isRequestOk(request.status);
                  return (
                    <TableRow
                      key={`${request.timestamp}-${request.model}-${index}`}
                      interactive
                      onClick={() => router.push(historyHref)}
                      className={cn(!ok && "bg-destructive/[0.04]")}
                    >
                      <TableCell className="max-w-[240px] pl-4 sm:pl-5">
                        <Link
                          href={historyHref}
                          onClick={(event) => event.stopPropagation()}
                          className="block truncate rounded-sm font-mono text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                          title={request.model}
                        >
                          {request.model || "Unknown"}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-[160px] truncate text-muted-foreground">
                        {request.provider || "—"}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={request.status} />
                      </TableCell>
                      <TableCell numeric className="text-foreground">
                        {formatNumber(request.promptTokens)}
                        <span className="text-muted-foreground"> / </span>
                        {formatNumber(request.completionTokens)}
                      </TableCell>
                      <TableCell numeric className="pr-4 text-muted-foreground sm:pr-5">
                        <time dateTime={request.timestamp} title={request.timestamp}>
                          {formatTimeAgo(request.timestamp)}
                        </time>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              compact
              icon="send"
              title="No recent requests"
              description="Point a client at your gateway base URL with one of your API keys."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href={apiKeysHref}>
                    {keys.length ? "View API keys" : "Create an API key"}
                  </Link>
                </Button>
              }
            />
          )}
        </Card>

        <div className="flex min-w-0 flex-col gap-5">
          <Card className="min-w-0 gap-0 overflow-hidden py-0">
            <SectionHeader title="Top models" description="Ranked by estimated spend" />
            {modelData.length ? (
              <ul className="flex flex-col gap-3.5 px-4 py-4 sm:px-5">
                {modelData.map((model, index) => {
                  const share = modelTopCost
                    ? (model.cost / modelTopCost) * 100
                    : modelTopRequests
                      ? (model.requests / modelTopRequests) * 100
                      : 0;
                  const color = CHART_RAMP[index % CHART_RAMP.length];

                  return (
                    <li key={`${model.name}|${model.provider}`} className="min-w-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="flex min-w-0 items-baseline gap-2">
                          <span
                            className="min-w-0 truncate font-mono text-xs text-foreground"
                            title={model.provider ? `${model.name} · ${model.provider}` : model.name}
                          >
                            {model.name}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            {formatExact(model.requests)} req
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-xs font-medium text-foreground">
                          {formatCurrency(model.cost)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(2, Math.min(100, share))}%`, backgroundColor: color }}
                          aria-hidden
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                compact
                icon="bar_chart"
                title="No model activity yet"
                description="Model distribution appears after the first request."
              />
            )}
          </Card>

          <Card className="min-w-0 gap-0 overflow-hidden py-0">
            <SectionHeader title="Outcomes" description={periodLabel} />
            {outcomeTotal ? (
              <div className="px-4 py-4 sm:px-5">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold tracking-tight">
                    {formatPercent(successRate * 100)}
                  </span>
                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                    success over {formatExact(outcomeTotal)} requests
                  </span>
                </div>
                <div className="mt-3 flex h-2 w-full gap-px overflow-hidden rounded-full bg-muted" aria-hidden>
                  {outcomeData.map((outcome) => (
                    <span
                      key={outcome.id}
                      className="h-full"
                      style={{
                        width: `${(outcome.value / outcomeTotal) * 100}%`,
                        backgroundColor: outcome.color,
                      }}
                    />
                  ))}
                </div>
                <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2">
                  {outcomeData.map((outcome) => (
                    <li key={outcome.id} className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: outcome.color }}
                      />
                      <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                        {outcome.name}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {formatExact(outcome.value)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <EmptyState
                compact
                icon="check_circle"
                title="No outcomes recorded"
                description="Success and failure counts appear after request details are stored."
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
