"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartTooltip, CHART_CURSOR_LINE, PageActions, SegmentedControl, Skeleton, StatTile } from "@/shared/components";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { CHART_GRID, CHART_LINE, CHART_TICK } from "@/shared/utils/chartTheme";
import { cn } from "@/shared/utils/cn";
import { formatTokens, formatUptime } from "./format";
import PxpipeControls from "./PxpipeControls";
import PxpipeHistory from "./PxpipeHistory";

const WINDOWS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7d", label: "7 days" },
  { value: "last30d", label: "30 days" },
  { value: "all", label: "All time" },
];

async function readJson(url, init) {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "The server did not answer");
  return data;
}

function stateLabel(status, health) {
  if (!status.installed) return "Not installed";
  if (health?.healthy) return "Healthy";
  return status.running ? "Running" : "Stopped";
}

export default function PxpipeClient() {
  const shellPath = useShellPath();
  const [status, setStatus] = useState(null);
  const [health, setHealth] = useState(null);
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState(null);
  const [windowId, setWindowId] = useState("last7d");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async ({ checkHealth = true } = {}) => {
    setLoading(true);
    setError("");
    try {
      const [nextStatus, nextStats, nextLogs] = await Promise.all([
        readJson("/api/pxpipe/status", { headers: { "Cache-Control": "no-store" } }),
        readJson("/api/pxpipe/stats"),
        readJson("/api/pxpipe/logs?limit=50"),
      ]);
      setStatus(nextStatus);
      setStats(nextStats);
      setLogs(nextLogs);
      // The check loads the module, so running it right after Stop would start it again.
      setHealth(nextStatus.installed && checkHealth
        ? await fetch("/api/pxpipe/health", { method: "POST" }).then((res) => res.json())
        : null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const figures = stats?.windows?.[windowId];
  const hasSavings = stats?.timeline?.some((day) => day.tokensSavedEst > 0);

  return (
    <div className="grid min-w-0 gap-10">
      <PageActions>
        <Button asChild variant="ghost"><Link href={shellPath("/dashboard/token-saver")}>Token Saver</Link></Button>
        <Button type="button" variant="outline" onClick={() => refresh()} disabled={loading}>
          <RefreshCw aria-hidden className={cn(loading && "animate-spin")} />
          <span>Refresh</span>
        </Button>
      </PageActions>

      {error ? (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden />
          <AlertTitle>PXPIPE did not load</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!status ? (loading ? <Skeleton className="h-72 rounded-xl" /> : null) : (
        <div className="grid gap-4">
          <p className="text-sm">
            <span className="font-semibold">{stateLabel(status, health)}</span>
            <span className="text-muted-foreground">
              {status.version ? ` · v${status.version}` : ""}
              {status.running ? ` · loaded for ${formatUptime(status.uptimeMs)}` : ""}
            </span>
          </p>
          <PxpipeControls status={status} health={health} onChanged={refresh} />
        </div>
      )}

      {figures ? (
        <section aria-labelledby="pxpipe-savings-title" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="pxpipe-savings-title" className="text-lg font-semibold">Savings</h2>
            <SegmentedControl options={WINDOWS} value={windowId} onChange={setWindowId} ariaLabel="Period" />
          </div>
          <div className="tile-grid grid-cols-2 lg:grid-cols-4">
            <StatTile label="Tokens saved" value={formatTokens(figures.tokensSavedEst)} sub={`${figures.savedPct}% less`} />
            <StatTile label="Tokens before" value={formatTokens(figures.tokensBeforeEst)} sub={`${formatTokens(figures.tokensAfterEst)} after`} />
            <StatTile label="Compressed" value={figures.compressed.toLocaleString()} sub={`of ${figures.requests.toLocaleString()} requests`} />
            <StatTile label="Average time" value={figures.avgCompressionMs} unit="ms" sub={`${figures.errors} errors`} />
          </div>
          <p className="mt-3 max-w-[75ch] text-[13px] text-muted-foreground">
            Estimated from the size of the request before and after. The Usage page has what the provider billed.
          </p>
        </section>
      ) : null}

      {hasSavings ? (
        <section aria-labelledby="pxpipe-chart-title" className="min-w-0">
          <h2 id="pxpipe-chart-title" className="mb-4 text-lg font-semibold">Tokens saved, last 30 days</h2>
          <div className="h-56 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.timeline} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="date" tick={CHART_TICK} tickFormatter={(date) => date.slice(5)} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={CHART_TICK} tickFormatter={formatTokens} width={48} tickLine={false} axisLine={false} />
                <Tooltip cursor={CHART_CURSOR_LINE} content={<ChartTooltip valueFormatter={formatTokens} />} />
                <Area name="Tokens saved" type="monotone" dataKey="tokensSavedEst" stroke={CHART_LINE} fill={CHART_LINE} fillOpacity={0.06} strokeWidth={2} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {stats ? (
        <section aria-labelledby="pxpipe-history-title" className="min-w-0">
          <h2 id="pxpipe-history-title" className="mb-4 text-lg font-semibold">Recent requests</h2>
          <PxpipeHistory events={stats.recent || []} />
        </section>
      ) : null}

      <section id="logs" aria-labelledby="pxpipe-logs-title" className="min-w-0 scroll-mt-20">
        <h2 id="pxpipe-logs-title" className="mb-4 text-lg font-semibold">Install log</h2>
        {logs?.installLog ? (
          <pre className="terminal-block max-h-64 overflow-auto whitespace-pre-wrap p-4" tabIndex={0} data-i18n-skip="true">{logs.installLog}</pre>
        ) : (
          <p className="text-sm text-muted-foreground">Empty. It fills when PXPIPE is installed from here.</p>
        )}
      </section>
    </div>
  );
}
