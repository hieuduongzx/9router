"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowRight, ChevronDown, RefreshCw } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { CHART_RAMP } from "@/shared/utils/chartTheme";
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

/** Segments named in the share strip; the rest is one grey block. */
const STRIP_SHOWN = CHART_RAMP.length;
const COLUMNS = "sm:grid sm:grid-cols-[2rem_minmax(0,1fr)_6rem_6rem_1rem] sm:items-center sm:gap-x-4 lg:grid-cols-[2rem_minmax(0,1fr)_6rem_6rem_6rem_6.5rem_1rem]";

const NUMBER = new Intl.NumberFormat("en-US");
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const COST = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const COST_PER_CALL = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });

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

/** What a row's totals are made of, and the way to the model's price when it has one. */
function Details({ model, published }) {
  const calls = Number(model.requests) || 0;
  const facts = [
    ["Input tokens", format(COMPACT, model.promptTokens)],
    ["Read from cache", format(COMPACT, model.cachedTokens)],
    ["Output tokens", format(COMPACT, model.completionTokens)],
    ["Tokens per call", calls ? format(COMPACT, model.totalTokens / calls) : "No data"],
    ["Cost per call", calls ? format(COST_PER_CALL, model.cost / calls) : "No data"],
    ["Cost", format(COST, model.cost), "lg:hidden"],
    ["Last call", formatRelative(model.lastUsed), "lg:hidden"],
  ];
  return (
    <div className="relative flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-t border-grid-line px-3.5 py-4 sm:pl-[3.875rem]">
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap">
        {facts.map(([label, value, className]) => (
          <div key={label} className={className}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {published ? (
        <Button asChild variant="outline" size="sm">
          <Link href={`/models?q=${encodeURIComponent(model.model)}`}><span>See its price</span><ArrowRight /></Link>
        </Button>
      ) : null}
    </div>
  );
}
Details.propTypes = { model: PropTypes.object.isRequired, published: PropTypes.bool };

export default function RankingBoard() {
  const { models: catalog } = usePublishedModels();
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

  // The rows on screen belong to the old choice until the new ones arrive.
  const choose = (setter) => (value) => {
    setLoading(true);
    setter(value);
  };
  const refresh = () => {
    setLoading(true);
    setRefreshNonce((nonce) => nonce + 1);
  };

  const models = Array.isArray(data?.models) ? data.models : [];
  const metric = sort === "tokens" ? "totalTokens" : "requests";
  const total = Number(sort === "tokens" ? data?.totalTokens : data?.totalRequests) || 0;
  const leaderValue = Math.max(1, ...models.map((model) => Number(model[metric]) || 0));

  const strip = models.slice(0, STRIP_SHOWN).map((model) => ({ name: model.model, share: total > 0 ? (Number(model[metric]) || 0) / total : 0 }));
  const rest = Math.max(0, 1 - strip.reduce((sum, entry) => sum + entry.share, 0));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5">
        <SegmentedControl ariaLabel="Time range" options={PERIODS} value={period} onChange={(value) => value !== period && choose(setPeriod)(value)} />
        <SegmentedControl ariaLabel="Rank by" options={SORTS} value={sort} onChange={(value) => value !== sort && choose(setSort)(value)} />
        <Button
          variant="ghost"
          size="icon"
          className="sm:ml-auto"
          aria-label="Refresh ranking"
          title="Refresh ranking"
          onClick={refresh}
        >
          <RefreshCw className={loading && data ? "animate-spin" : undefined} />
        </Button>
      </div>

      {loading && !data ? (
        <div className="mt-8 grid gap-1.5" role="status" aria-label="Loading ranking">
          <Skeleton className="mb-6 h-16 rounded-md" />
          {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11 rounded-md" />)}
        </div>
      ) : error ? (
        <EmptyState title="The ranking did not load" description={`${error}. Refresh to try again.`} action={<Button variant="outline" onClick={refresh}>Try again</Button>} />
      ) : models.length === 0 ? (
        period === "all" ? (
          <EmptyState
            icon="monitoring"
            title="No calls yet"
            description="The first call through this gateway starts the ranking."
            action={<Button asChild variant="outline"><Link href="/#connect">Connect a client</Link></Button>}
          />
        ) : (
          <EmptyState
            icon="monitoring"
            title="No calls in this period"
            description="Choose a longer time range to see earlier traffic."
            action={<Button variant="outline" onClick={() => choose(setPeriod)("all")}>Show all time</Button>}
          />
        )
      ) : (
        <div aria-busy={loading} className={cn("transition-opacity duration-150", loading && "opacity-60")}>
          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
            {[["Requests", format(NUMBER, data.totalRequests)], ["Tokens", format(COMPACT, data.totalTokens)], ["Models", format(NUMBER, models.length)]].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-headline mt-0.5 text-2xl tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div aria-hidden className="mt-6 flex h-9 gap-0.5 overflow-hidden rounded-md">
            {strip.map((entry, index) => (
              <span key={entry.name} title={entry.name} className="min-w-1 transition-[flex-grow] duration-300 ease-snappy" style={{ backgroundColor: CHART_RAMP[index], flex: `${entry.share} 1 0` }} />
            ))}
            {rest > 0.001 ? <span className="min-w-1 bg-white/8" style={{ flex: `${rest} 1 0` }} /> : null}
          </div>

          <div aria-hidden className={cn("mb-1.5 mt-8 hidden rounded-md bg-muted px-3.5 py-1.5 text-xs text-muted-foreground", COLUMNS)}>
            <span>Rank</span>
            <span>Model</span>
            <span className="text-right">Requests</span>
            <span className="text-right">Tokens</span>
            <span className="hidden text-right lg:block">Cost</span>
            <span className="hidden text-right lg:block">Last call</span>
            <span />
          </div>
          <ol className="grid gap-1.5 max-sm:mt-8">
            {models.map((model, index) => {
              const value = Number(model[metric]) || 0;
              const share = total > 0 ? `${((value / total) * 100).toFixed(1)}%` : "0%";
              const listed = catalog.find((entry) => entry.id === model.model);
              return (
                <li key={`${model.rank}-${model.model}`} className="overflow-hidden rounded-md bg-card text-sm">
                  <details className="group">
                    <summary className="relative block cursor-pointer list-none outline-none transition-colors hover:bg-white/4 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                      <span aria-hidden className="absolute inset-y-0 left-0 bg-white/7 transition-[width] duration-300 ease-snappy" style={{ width: `${(value / leaderValue) * 100}%` }} />
                      <div className={cn("relative px-3.5 py-3", COLUMNS)}>
                        <span className="hidden items-center gap-2 font-mono text-xs text-muted-foreground sm:flex">
                          {index < STRIP_SHOWN ? <span aria-hidden className="size-2 rounded-[2px]" style={{ backgroundColor: CHART_RAMP[index] }} /> : null}
                          {model.rank}
                        </span>
                        <span className="flex min-w-0 items-baseline gap-2.5">
                          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground sm:hidden">
                            {index < STRIP_SHOWN ? <span aria-hidden className="size-2 rounded-[2px]" style={{ backgroundColor: CHART_RAMP[index] }} /> : null}
                            {model.rank}
                          </span>
                          {listed ? <LobeProviderIcon iconKey={listed.providerIcon} name={listed.provider} className="size-5 self-center" /> : null}
                          <span className="truncate font-semibold" title={model.model} data-i18n-skip="true">{model.model}</span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground max-sm:ml-auto">{share}</span>
                        </span>
                        <span className={cn("text-right tabular-nums max-sm:hidden", sort === "requests" ? "font-semibold" : "text-muted-foreground")}>{format(NUMBER, model.requests)}</span>
                        <span className={cn("text-right tabular-nums max-sm:hidden", sort === "tokens" ? "font-semibold" : "text-muted-foreground")}>{format(COMPACT, model.totalTokens)}</span>
                        <span className="hidden text-right tabular-nums text-muted-foreground lg:block">{format(COST, model.cost)}</span>
                        <span className="hidden text-right tabular-nums text-muted-foreground lg:block">{formatRelative(model.lastUsed)}</span>
                        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform duration-200 ease-snappy group-open:rotate-180 max-sm:hidden" />
                        <dl className="mt-2 flex gap-5 text-xs text-muted-foreground sm:hidden">
                          <div className="flex gap-1.5"><dt>Requests</dt><dd className="tabular-nums text-foreground">{format(NUMBER, model.requests)}</dd></div>
                          <div className="flex gap-1.5"><dt>Tokens</dt><dd className="tabular-nums text-foreground">{format(COMPACT, model.totalTokens)}</dd></div>
                          <ChevronDown aria-hidden className="ml-auto size-4 transition-transform duration-200 ease-snappy group-open:rotate-180" />
                        </dl>
                      </div>
                    </summary>
                    <Details model={model} published={Boolean(listed)} />
                  </details>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
