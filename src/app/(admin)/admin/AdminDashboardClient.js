"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, ArrowRight, RefreshCw, Server, Settings, Users } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import PageHeader from "@/shared/components/PageHeader";
import PeriodDropdown from "@/shared/components/PeriodDropdown";
import StatTile from "@/shared/components/StatTile";
import ChartTooltip, { CHART_CURSOR_LINE } from "@/shared/components/ChartTooltip";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Progress } from "@/shared/components/ui/progress";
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
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { cn } from "@/shared/utils/cn";
import { normalizeUsageChartPoints } from "@/shared/utils/usageChart";
import { summarizeProviderHealth } from "@/shared/utils/providerHealth";
import { CHART_COLORS, CHART_GRID, CHART_TICK } from "@/shared/utils/chartTheme";

const COLOR_INPUT = CHART_COLORS.input;
const COLOR_OUTPUT = CHART_COLORS.output;
const COLOR_COST = CHART_COLORS.cost;

const DEFAULT_PERIOD = "24h";
const CHART_HEIGHT = 280;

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

function formatLatency(value) {
  if (!Number.isFinite(value)) return "—";
  if (value >= 1000) return `${(value / 1000).toFixed(1)}s`;
  return `${Math.round(value)}ms`;
}

async function fetchJson(path, signal) {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

/** Card header with a bottom hairline; title is Inter `text-sm font-semibold`. */
function SectionHeader({ title, description, action }) {
  return (
    <CardHeader className="border-b py-3 [.border-b]:pb-3">
      <CardTitle>{title}</CardTitle>
      {description ? <CardDescription className="text-xs">{description}</CardDescription> : null}
      {action ? <CardAction className="flex-wrap justify-end">{action}</CardAction> : null}
    </CardHeader>
  );
}

SectionHeader.propTypes = {
  title: PropTypes.node,
  description: PropTypes.node,
  action: PropTypes.node,
};

/** Geometry-matched loading state: toolbar, 4 tiles, chart card, 2×2 tables, actions. */
function AdminDashboardSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-6 pb-8" aria-busy="true" aria-label="Loading admin dashboard">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="size-8" />
        </div>
      </div>
      <div className="tile-grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2 p-4 sm:p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-6 w-64" />
        </div>
        <div className="px-4 py-4 sm:px-5">
          <Skeleton className="w-full" style={{ height: CHART_HEIGHT }} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-64 w-full rounded-lg" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-[68px] w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function LegendChip({ color, label, line = false }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span
        aria-hidden
        className={cn("shrink-0 rounded-[2px]", line ? "h-0.5 w-3.5" : "size-2")}
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

LegendChip.propTypes = { color: PropTypes.string, label: PropTypes.string, line: PropTypes.bool };

/** p50 / p95 / avg strip shown in the System Usage header. */
function LatencyStrip({ latency }) {
  const hasLatency = Boolean(latency && latency.count > 0);
  const items = [
    { label: "p50", value: latency?.p50 },
    { label: "p95", value: latency?.p95 },
    { label: "avg", value: latency?.avg },
  ];
  return (
    <dl
      className="flex items-center divide-x divide-border rounded-md border bg-muted/40"
      aria-label="Request latency"
      title={hasLatency ? `Latency over ${formatExact(latency.count)} recorded requests` : "No latency recorded"}
    >
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline gap-1.5 px-2.5 py-1">
          <dt className="text-[11px] font-medium text-muted-foreground">{item.label}</dt>
          <dd className="font-mono text-xs font-semibold text-foreground">
            {hasLatency ? formatLatency(item.value) : "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

LatencyStrip.propTypes = {
  latency: PropTypes.shape({
    count: PropTypes.number,
    p50: PropTypes.number,
    p95: PropTypes.number,
    avg: PropTypes.number,
  }),
};

const BREAKDOWN_LIMIT = 8;
const HIDDEN_ACCOUNT_IDS = new Set(["__local__", "__unassigned__"]);

const SORT_METRICS = [
  { value: "requests", label: "Requests" },
  { value: "cost", label: "Cost" },
  { value: "tokens", label: "Tokens" },
];

function tokenTotal(row) {
  return (Number(row?.promptTokens) || 0) + (Number(row?.completionTokens) || 0);
}

function metricValue(row, metric) {
  return Number(row?.[metric]) || 0;
}

/** Rows with traffic, sorted by the chosen metric, capped to the top N. */
function rankRows(rows, metric) {
  const active = rows
    .filter((row) => (Number(row.requests) || 0) > 0)
    .sort((a, b) => metricValue(b, metric) - metricValue(a, metric) || (b.requests - a.requests));
  return {
    rows: active.slice(0, BREAKDOWN_LIMIT),
    extra: Math.max(0, active.length - BREAKDOWN_LIMIT),
    total: active.reduce((sum, row) => sum + metricValue(row, metric), 0),
  };
}

function ShareCell({ value, max, total }) {
  const barPct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const sharePct = total > 0 ? (value / total) * 100 : 0;
  return (
    <span className="flex items-center justify-end gap-2">
      <Progress
        value={barPct}
        className="h-1 w-14 bg-muted"
        indicatorClassName="bg-primary"
        aria-hidden
      />
      <span className="w-10 shrink-0 text-right font-mono tabular-nums text-muted-foreground">
        {formatPercent(sharePct)}
      </span>
    </span>
  );
}

ShareCell.propTypes = { value: PropTypes.number, max: PropTypes.number, total: PropTypes.number };

const METRIC_FORMAT = {
  requests: formatExact,
  tokens: formatNumber,
  cost: formatCurrency,
};

function BreakdownTable({ title, href, hrefLabel, ranking, metric, emptyHint, nameLabel = "Name" }) {
  const { rows, extra, total } = ranking;
  const max = rows.reduce((value, row) => Math.max(value, metricValue(row, metric)), 0);
  const metricLabel = SORT_METRICS.find((item) => item.value === metric)?.label || "Requests";
  const columns = [
    { key: "requests", label: "Requests" },
    { key: "tokens", label: "Tokens" },
    { key: "cost", label: "Cost" },
  ];

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <SectionHeader
        title={title}
        description={`Top ${BREAKDOWN_LIMIT} by ${metricLabel.toLowerCase()}`}
        action={
          href ? (
            <Button asChild variant="ghost" size="xs" className="gap-1">
              <Link href={href}>
                {hrefLabel}
                <ArrowRight />
              </Link>
            </Button>
          ) : null
        }
      />
      {rows.length === 0 ? (
        <EmptyState compact icon="bar_chart" title="No traffic in this period" description={emptyHint} />
      ) : (
        <Table className="min-w-[36rem] text-xs">
          <TableCaption className="sr-only">{`${title}, sorted by ${metricLabel.toLowerCase()}`}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 pl-4 sm:pl-5">#</TableHead>
              <TableHead>{nameLabel}</TableHead>
              {columns.map((column) => (
                <TableHead
                  key={column.key}
                  numeric
                  aria-sort={column.key === metric ? "descending" : undefined}
                  className={cn(column.key === metric && "text-foreground")}
                >
                  {column.label}
                </TableHead>
              ))}
              <TableHead numeric className="pr-4 sm:pr-5">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={row.id}>
                <TableCell numeric className="pl-4 text-left text-muted-foreground sm:pl-5">
                  {index + 1}
                </TableCell>
                <TableCell className="max-w-64">
                  {row.href ? (
                    <Link
                      href={row.href}
                      className="block truncate rounded-sm font-mono font-medium text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      {row.primary}
                    </Link>
                  ) : (
                    <p className="truncate font-mono font-medium text-foreground">{row.primary}</p>
                  )}
                  {row.secondary ? (
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{row.secondary}</p>
                  ) : null}
                </TableCell>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    numeric
                    className={column.key === metric ? "font-medium text-foreground" : "text-muted-foreground"}
                  >
                    {METRIC_FORMAT[column.key](row[column.key])}
                  </TableCell>
                ))}
                <TableCell className="pr-4 sm:pr-5">
                  <ShareCell value={metricValue(row, metric)} max={max} total={total} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {rows.length > 0 && extra > 0 ? (
        <p className="border-t px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
          {extra} more in this period
        </p>
      ) : null}
    </Card>
  );
}

BreakdownTable.propTypes = {
  title: PropTypes.string.isRequired,
  href: PropTypes.string,
  hrefLabel: PropTypes.string,
  ranking: PropTypes.shape({
    rows: PropTypes.array,
    extra: PropTypes.number,
    total: PropTypes.number,
  }).isRequired,
  metric: PropTypes.oneOf(["requests", "cost", "tokens"]).isRequired,
  emptyHint: PropTypes.string,
  nameLabel: PropTypes.string,
};

function QuickAction({ href, icon: ActionIcon, title, description }) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-3 rounded-lg border bg-card px-4 py-3.5 outline-none",
        "transition-colors duration-150 ease-snappy hover:border-foreground/25",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50",
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground transition-colors group-hover:text-foreground">
        <ActionIcon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold tracking-tight text-foreground">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{description}</span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-4 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-all duration-150 ease-snappy group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
      />
    </Link>
  );
}

QuickAction.propTypes = {
  href: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
};

export default function AdminDashboardClient() {
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [stats, setStats] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [users, setUsers] = useState([]);
  const [connections, setConnections] = useState(null);
  const [sortMetric, setSortMetric] = useState("requests");

  const fetchDashboardData = useCallback(async (signal) => {
    const results = await Promise.allSettled([
      fetchJson(`/api/usage/stats?period=${period}&scope=system`, signal),
      fetchJson(`/api/usage/chart?period=${period}&scope=system`, signal),
      fetchJson("/api/users", signal),
      fetchJson("/api/providers", signal),
    ]);

    if (signal?.aborted) return;

    const [statsResult, chartResult, usersResult, providersResult] = results;
    if (statsResult.status === "fulfilled") setStats(statsResult.value);
    if (chartResult.status === "fulfilled") {
      setChartData(normalizeUsageChartPoints(chartResult.value));
    }
    if (usersResult.status === "fulfilled") {
      setUsers(Array.isArray(usersResult.value?.users) ? usersResult.value.users : []);
    }
    if (providersResult.status === "fulfilled") {
      // GET /api/providers returns `{ connections }` (credentials stripped
      // server-side). This used to read `.providers`, which never existed, so
      // "Active Providers" always showed 0.
      const list = providersResult.value?.connections;
      setConnections(Array.isArray(list) ? list : []);
    }

    const usageFailed = statsResult.status === "rejected" || chartResult.status === "rejected";
    setError(usageFailed ? "System usage data could not be loaded. Try refreshing this page." : "");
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

  const promptTokens = Number(stats?.totalPromptTokens || 0);
  const completionTokens = Number(stats?.totalCompletionTokens || 0);
  const cachedTokens = Number(stats?.totalCachedTokens || 0);
  const totalTokens = promptTokens + completionTokens;
  const totalCost = Number(stats?.totalCost || 0);
  const totalRequests = Number(stats?.totalRequests || 0);
  const cacheRate = promptTokens ? cachedTokens / promptTokens : 0;

  const chartHasData = chartData.some(
    (point) => Number(point.tokens) > 0 || Number(point.cost) > 0 || Number(point.requests) > 0,
  );
  const activeUsers = users.filter((u) => u.isActive).length;
  const health = useMemo(() => summarizeProviderHealth(connections || []), [connections]);
  const periodLabel = getUsagePeriodLabel(period);

  const accountRanking = useMemo(() => rankRows(Object.values(stats?.byUser || {}).map((user) => ({
    id: user.userId || user.username,
    primary: user.username || "Unknown",
    secondary: user.email || "",
    requests: Number(user.requests) || 0,
    tokens: tokenTotal(user),
    cost: Number(user.cost) || 0,
    href: user.userId && !HIDDEN_ACCOUNT_IDS.has(user.userId) ? `/admin/users/${user.userId}` : "",
  })), sortMetric), [stats, sortMetric]);

  const modelRanking = useMemo(() => rankRows(Object.values(stats?.byModel || {}).map((model) => ({
    id: `${model.rawModel || ""}|${model.provider || ""}`,
    primary: model.rawModel || "Unknown",
    secondary: model.provider || "",
    requests: Number(model.requests) || 0,
    tokens: tokenTotal(model),
    cost: Number(model.cost) || 0,
  })), sortMetric), [stats, sortMetric]);

  const providerRanking = useMemo(() => rankRows(Object.values(stats?.byProvider || {}).map((provider) => ({
    id: provider.providerId || provider.provider,
    primary: provider.provider || provider.providerId || "Unknown",
    secondary: "",
    requests: Number(provider.requests) || 0,
    tokens: tokenTotal(provider),
    cost: Number(provider.cost) || 0,
  })), sortMetric), [stats, sortMetric]);

  const statusRows = useMemo(() => {
    const byStatus = stats?.byStatus || {};
    const rows = [
      { key: "success", label: "Succeeded", dot: "bg-success" },
      { key: "error", label: "Failed", dot: "bg-destructive" },
      { key: "rate_limited", label: "Rate limited", dot: "bg-warning" },
    ];
    if ((Number(byStatus.other) || 0) > 0) rows.push({ key: "other", label: "Other", dot: "bg-muted-foreground" });
    const total = rows.reduce((sum, row) => sum + (Number(byStatus[row.key]) || 0), 0);
    return { rows, total, byStatus };
  }, [stats]);

  const successCount = Number(statusRows.byStatus.success) || 0;
  const successRate = statusRows.total ? successCount / statusRows.total : 0;
  const latency = stats?.latency?.all;

  if (loading && !stats) return <AdminDashboardSkeleton />;

  const providersLoaded = connections !== null;
  const providerTileSub = !providersLoaded
    ? "Provider status unavailable"
    : health.total === 0
      ? "No provider connections yet"
      : `${formatExact(health.connected)} connected · ${formatExact(health.errors)} error${health.errors === 1 ? "" : "s"}${health.disabled ? ` · ${formatExact(health.disabled)} off` : ""}`;

  return (
    <div className="flex min-w-0 flex-col gap-6 pb-8">
      {error ? (
        <div className="rounded-lg border border-warning/25 bg-warning/10 px-4 py-3 text-sm text-foreground" role="status">
          {error}
        </div>
      ) : null}

      <section aria-labelledby="admin-overview" className="flex min-w-0 flex-col gap-4">
        <PageHeader
          id="admin-overview"
          title="System overview"
          description={`All accounts · ${periodLabel}`}
          actions={
            <>
              <PeriodDropdown value={period} onChange={setPeriod} disabled={refreshing} />
              <Button
                type="button"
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

        <div className="tile-grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            chip="requests"
            label="Total requests"
            value={formatExact(totalRequests)}
            href="/admin/activity"
            sub={
              statusRows.total
                ? `${formatPercent(successRate * 100)} ok · ${formatExact(statusRows.total - successCount)} not ok`
                : "No requests in this period"
            }
          />
          <StatTile
            chip="tokens"
            label="Total tokens"
            value={formatNumber(totalTokens)}
            sub={`${formatNumber(promptTokens)} in · ${formatNumber(completionTokens)} out · ${formatPercent(cacheRate * 100)} cached`}
          />
          <StatTile
            chip="cost"
            label="System spend"
            value={formatCurrency(totalCost)}
            sub={`Estimated · ${formatExact(activeUsers)} active account${activeUsers === 1 ? "" : "s"}`}
          />
          <StatTile
            chip={health.errors > 0 ? "danger" : "success"}
            label="Provider health"
            value={
              providersLoaded ? (
                <span className="flex items-baseline gap-1">
                  {formatExact(health.connectedProviderCount)}
                  <span className="text-sm font-medium text-muted-foreground">
                    / {formatExact(health.providerCount)} providers
                  </span>
                </span>
              ) : (
                "—"
              )
            }
            href="/admin/providers"
            sub={
              health.errors > 0 ? (
                <span className="text-destructive">{providerTileSub}</span>
              ) : (
                providerTileSub
              )
            }
          />
        </div>
      </section>

      <Card className="min-w-0 gap-0 overflow-hidden py-0">
        <SectionHeader
          title="System usage"
          description={periodLabel}
          action={
            <>
              <LatencyStrip latency={latency} />
              <Button asChild variant="ghost" size="xs" className="gap-1">
                <Link href="/admin/activity">
                  Activity
                  <ArrowRight />
                </Link>
              </Button>
            </>
          }
        />
        <div className="flex flex-wrap items-center gap-3 px-4 pt-3 sm:px-5">
          <LegendChip color={COLOR_INPUT} label="Input tokens" />
          <LegendChip color={COLOR_OUTPUT} label="Output tokens" />
          <LegendChip color={COLOR_COST} label="Cost" line />
        </div>
        <div
          className="min-w-0 px-2 pb-3 pt-2 sm:px-4"
          role="img"
          aria-label="System-wide token usage and cost over the selected period"
        >
          {chartHasData ? (
            <div style={{ height: CHART_HEIGHT }} className="w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} {...CHART_GRID} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={CHART_TICK}
                    tickMargin={10}
                    minTickGap={16}
                  />
                  <YAxis
                    yAxisId="tokens"
                    tickLine={false}
                    axisLine={false}
                    tick={CHART_TICK}
                    tickFormatter={formatNumber}
                    width={54}
                  />
                  {/* Cost gets its own visible scale: on a hidden axis the line's height meant nothing. */}
                  <YAxis
                    yAxisId="cost"
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    tick={CHART_TICK}
                    tickFormatter={formatCurrency}
                    width={60}
                  />
                  <Tooltip
                    cursor={CHART_CURSOR_LINE}
                    content={
                      <ChartTooltip
                        valueFormatter={(value, name) =>
                          name === "Cost" ? formatCurrency(value) : formatNumber(value)
                        }
                      />
                    }
                  />
                  <Area
                    yAxisId="tokens"
                    type="monotone"
                    dataKey="promptTokens"
                    name="Input"
                    stackId="tokens"
                    stroke={COLOR_INPUT}
                    fill={COLOR_INPUT}
                    fillOpacity={0.22}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                  <Area
                    yAxisId="tokens"
                    type="monotone"
                    dataKey="completionTokens"
                    name="Output"
                    stackId="tokens"
                    stroke={COLOR_OUTPUT}
                    fill={COLOR_OUTPUT}
                    fillOpacity={0.22}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="cost"
                    type="monotone"
                    dataKey="cost"
                    name="Cost"
                    stroke={COLOR_COST}
                    strokeWidth={1.75}
                    dot={false}
                    activeDot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              compact
              icon="monitoring"
              className="min-h-[280px]"
              title="No traffic in this period"
              description="System-wide usage appears here as requests flow through the gateway."
            />
          )}
        </div>
      </Card>

      <section aria-labelledby="admin-breakdown" className="flex min-w-0 flex-col gap-4">
        <PageHeader
          id="admin-breakdown"
          title="Breakdown"
          description={periodLabel}
          actions={
            <Tabs value={sortMetric} onValueChange={setSortMetric} className="gap-0">
              <TabsList className="h-8" aria-label="Sort breakdown tables by">
                {SORT_METRICS.map((item) => (
                  <TabsTrigger key={item.value} value={item.value} className="px-2.5 text-xs">
                    By {item.label.toLowerCase()}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <BreakdownTable
            title="Top accounts"
            nameLabel="Account"
            href="/admin/users"
            hrefLabel="Accounts"
            ranking={accountRanking}
            metric={sortMetric}
            emptyHint="Account traffic shows up here once requests are made with an API key."
          />
          <BreakdownTable
            title="Top models"
            nameLabel="Model"
            href="/admin/models"
            hrefLabel="Models"
            ranking={modelRanking}
            metric={sortMetric}
            emptyHint="Model traffic shows up here as requests flow through the gateway."
          />
          <BreakdownTable
            title="Top providers"
            nameLabel="Provider"
            href="/admin/providers"
            hrefLabel="Providers"
            ranking={providerRanking}
            metric={sortMetric}
            emptyHint="Provider traffic shows up here once a connection serves a request."
          />
          <Card className="min-w-0 gap-0 overflow-hidden py-0">
            <SectionHeader title="Request outcomes" description="Share of all requests" />
            {statusRows.total === 0 ? (
              <EmptyState
                compact
                icon="check_circle"
                title="No traffic in this period"
                description="Succeeded, failed, and rate-limited requests are counted here."
              />
            ) : (
              <Table className="min-w-[20rem] text-xs">
                <TableCaption className="sr-only">{`Request outcomes for ${periodLabel}`}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4 sm:pl-5">Outcome</TableHead>
                    <TableHead numeric>Requests</TableHead>
                    <TableHead numeric className="pr-4 sm:pr-5">Share</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statusRows.rows.map((row) => {
                    const count = Number(statusRows.byStatus[row.key]) || 0;
                    const sharePct = statusRows.total > 0 ? (count / statusRows.total) * 100 : 0;
                    return (
                      <TableRow key={row.key}>
                        <TableCell className="pl-4 sm:pl-5">
                          <span className="inline-flex items-center gap-2 font-medium text-foreground">
                            <span aria-hidden className={cn("size-2 shrink-0 rounded-[2px]", row.dot)} />
                            {row.label}
                          </span>
                        </TableCell>
                        <TableCell numeric className="text-foreground">{formatExact(count)}</TableCell>
                        <TableCell className="pr-4 sm:pr-5">
                          <span className="flex items-center justify-end gap-2">
                            <Progress
                              value={sharePct}
                              className="h-1 w-14 bg-muted"
                              indicatorClassName={row.dot}
                              aria-hidden
                            />
                            <span className="w-10 shrink-0 text-right font-mono tabular-nums text-muted-foreground">
                              {formatPercent(sharePct)}
                            </span>
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      </section>

      <section aria-labelledby="admin-quick-actions" className="flex min-w-0 flex-col gap-4">
        <PageHeader id="admin-quick-actions" title="Quick actions" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <QuickAction
            href="/admin/users"
            icon={Users}
            title="Manage accounts"
            description={`${formatExact(activeUsers)} active account${activeUsers === 1 ? "" : "s"}`}
          />
          <QuickAction
            href="/admin/providers"
            icon={Server}
            title="Providers"
            description={
              providersLoaded
                ? `${formatExact(health.connected)} connected${health.errors ? ` · ${formatExact(health.errors)} errors` : ""}`
                : "Connections and credentials"
            }
          />
          <QuickAction
            href="/admin/activity"
            icon={Activity}
            title="Activity"
            description="System, provider, and request logs"
          />
          <QuickAction
            href="/admin/settings"
            icon={Settings}
            title="Settings"
            description="Routing, auth, and network"
          />
        </div>
      </section>
    </div>
  );
}
