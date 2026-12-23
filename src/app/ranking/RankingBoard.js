"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { cn } from "@/shared/utils/cn";

const PERIODS = [
  { value: "1h", label: "Hour" },
  { value: "24h", label: "Day" },
  { value: "7d", label: "Week" },
  { value: "30d", label: "Month" },
  { value: "all", label: "All time" },
];
const SORTS = [
  { value: "requests", label: "Requests" },
  { value: "tokens", label: "Tokens" },
];

const NUMBER = new Intl.NumberFormat("en-US");
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const COST = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function format(formatter, value) {
  return value != null && Number.isFinite(Number(value)) ? formatter.format(Number(value)) : "No data";
}

function formatRelative(timestamp) {
  const then = timestamp ? new Date(timestamp).getTime() : NaN;
  if (!Number.isFinite(then)) return "No data";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function RankingBoard() {
  const [period, setPeriod] = useState("7d");
  const [sort, setSort] = useState("requests");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Bumping this re-runs the fetch effect — the Refresh button's trigger.
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;

    const runFetch = () =>
      fetch(
        `/api/ranking/models?period=${encodeURIComponent(period)}&sort=${encodeURIComponent(sort)}&limit=50`,
        { cache: "no-store", signal: controller.signal },
      )
        .then(async (response) => {
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error || "Unable to load ranking");
          setData(payload);
          setError("");
        })
        .catch((reason) => {
          if (!alive || reason?.name === "AbortError") return;
          setError(reason.message || "Unable to load ranking");
        })
        .finally(() => {
          if (alive) setLoading(false);
        });

    runFetch();
    // Leaderboards read well when they breathe on their own — refresh
    // quietly every minute while the tab is open.
    const timer = setInterval(runFetch, 60_000);

    return () => {
      alive = false;
      clearInterval(timer);
      controller.abort();
    };
  }, [period, sort, refreshNonce]);

  const models = Array.isArray(data?.models) ? data.models : [];
  const metric = sort === "tokens" ? "totalTokens" : "requests";
  const total = Number(sort === "tokens" ? data?.totalTokens : data?.totalRequests) || 0;
  const leaderValue = Math.max(1, ...models.map((model) => Number(model[metric]) || 0));

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-3 p-4 sm:p-6">
        <SegmentedControl ariaLabel="Time range" options={PERIODS} value={period} onChange={setPeriod} />
        <SegmentedControl ariaLabel="Rank by" options={SORTS} value={sort} onChange={setSort} />
        <div className="flex items-center gap-3 sm:ml-auto">
          <p className="text-sm text-muted-foreground">
            {data ? `${format(NUMBER, data.totalRequests)} requests, ${format(COMPACT, data.totalTokens)} tokens` : ""}
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh ranking"
            title="Refresh ranking"
            onClick={() => {
              setLoading(true);
              setRefreshNonce((nonce) => nonce + 1);
            }}
          >
            <RefreshCw className={loading && data ? "animate-spin" : undefined} />
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <div className="grid gap-3 px-6 pb-6" role="status" aria-label="Loading ranking">
          {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11" />)}
        </div>
      ) : error ? (
        <EmptyState title="The ranking did not load" description={`${error}. Refresh to try again.`} />
      ) : models.length === 0 ? (
        <EmptyState title="No calls in this period" description="Choose a longer time range to see earlier traffic." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14">Rank</TableHead>
              <TableHead>Model</TableHead>
              <TableHead className="w-[26%] max-md:hidden">Share of {sort}</TableHead>
              <TableHead numeric className={cn(sort !== "requests" && "max-sm:hidden")}>Requests</TableHead>
              <TableHead numeric className={cn(sort !== "tokens" && "max-sm:hidden")}>Tokens</TableHead>
              <TableHead numeric className="max-lg:hidden">Cost</TableHead>
              <TableHead numeric className="max-lg:hidden">Last call</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {models.map((model) => {
              const value = Number(model[metric]) || 0;
              return (
                <TableRow key={`${model.rank}-${model.model}`}>
                  <TableCell className={cn("font-semibold", model.rank > 3 && "font-normal text-muted-foreground")}>
                    {model.rank}
                  </TableCell>
                  <TableCell className="max-w-[22rem] max-sm:max-w-[10rem]">
                    <span className="block truncate font-semibold" title={model.model}>{model.model}</span>
                  </TableCell>
                  <TableCell className="max-md:hidden">
                    <span className="flex items-center gap-3">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                        <span
                          className="block h-full rounded-full bg-chart-1"
                          style={{ width: `${Math.max(2, Math.round((value / leaderValue) * 100))}%` }}
                        />
                      </span>
                      <span className="w-12 text-right text-[13px] text-muted-foreground">
                        {total > 0 ? `${((value / total) * 100).toFixed(1)}%` : "0%"}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell numeric className={cn(sort === "requests" ? "font-semibold" : "max-sm:hidden")}>{format(NUMBER, model.requests)}</TableCell>
                  <TableCell numeric className={cn(sort === "tokens" ? "font-semibold" : "max-sm:hidden")}>{format(COMPACT, model.totalTokens)}</TableCell>
                  <TableCell numeric className="max-lg:hidden">{format(COST, model.cost)}</TableCell>
                  <TableCell numeric className="text-muted-foreground max-lg:hidden">{formatRelative(model.lastUsed)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
