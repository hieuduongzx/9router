"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import PropTypes from "prop-types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, ChartColumn, CircleX, Coins, Layers } from "lucide-react";
import { useShellPath } from "@/shared/hooks/useShellPath";
import UsageBreakdownCard from "@/app/(dashboard)/dashboard/usage/components/UsageBreakdownCard";
import { useUsageReport } from "@/app/(dashboard)/dashboard/usage/components/useUsageReport";
import EmptyState from "./EmptyState";
import StatTile from "./StatTile";
import UsageFilterBar, { CUSTOM_PERIOD, EMPTY_USAGE_FILTERS } from "./UsageFilterBar";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { cn } from "@/shared/utils/cn";
import { formatCompact, formatCount, formatMoney, formatPercent } from "./usageFormat";

// Recharts stays out of the first bundle.
const UsageTrendCard = dynamic(() => import("@/app/(dashboard)/dashboard/usage/components/UsageTrendCard"), {
  ssr: false,
  loading: () => <Skeleton className="h-[360px] rounded-lg" />,
});

const SORT_FIELDS = new Set(["name", "requests", "totalTokens", "cost", "lastUsed"]);
/** Sort names older links carry in `?sortBy=`. */
const SORT_ALIASES = { rawModel: "name", keyName: "name", totalCost: "cost" };

function useBreakdownSort() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const raw = searchParams.get("sortBy") || "cost";
  const wanted = SORT_ALIASES[raw] || raw;
  const sortBy = SORT_FIELDS.has(wanted) ? wanted : "cost";
  const sortOrder = searchParams.get("sortOrder") === "asc" ? "asc" : "desc";
  const onSort = useCallback((field) => {
    const params = new URLSearchParams(searchParams.toString());
    const flipped = sortOrder === "asc" ? "desc" : "asc";
    params.set("sortBy", field);
    params.set("sortOrder", field === sortBy ? flipped : field === "name" ? "asc" : "desc");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams, sortBy, sortOrder]);
  return { sortBy, sortOrder, onSort };
}

/** How many calls went wrong, each count opening the calls behind it. */
function Problems({ failed, rateLimited, hrefFor }) {
  const groups = [
    { status: "error", count: failed, label: "failed", className: "text-destructive" },
    { status: "rate_limited", count: rateLimited, label: "rate limited", className: "text-warning" },
  ].filter((group) => group.count > 0);
  if (!groups.length) return "None failed";
  return (
    <span className="flex flex-wrap gap-x-3">
      {groups.map(({ status, count, label, className }) => {
        const text = <><span>{formatCount(count)}</span> <span>{label}</span></>;
        return hrefFor ? (
          <Link key={status} href={hrefFor(status)} className={cn("touch-target relative rounded-sm font-medium underline decoration-current/40 underline-offset-4 outline-none hover:decoration-current focus-visible:ring-[3px] focus-visible:ring-ring/60", className)}>{text}</Link>
        ) : <span key={status}>{text}</span>;
      })}
    </span>
  );
}

Problems.propTypes = { failed: PropTypes.number, rateLimited: PropTypes.number, hrefFor: PropTypes.func };

function Totals({ totals, system, failuresHref }) {
  const { promptTokens, completionTokens, cachedTokens, failed, rateLimited } = totals;
  const hasSplit = promptTokens !== undefined;
  return (
    <div className="tile-grid grid-cols-2 lg:grid-cols-4">
      <StatTile tint="orange" icon={<Coins aria-hidden className="size-4 shrink-0 text-chip-cost" />} label="Cost" value={formatMoney(totals.cost)} sub={system ? "At listed rates" : "Each call rounds up to the cent"} />
      <StatTile
        tint="blue"
        icon={<ChartColumn aria-hidden className="size-4 shrink-0 text-chip-requests" />}
        label="Requests"
        value={formatCount(totals.requests)}
        sub={failed === undefined ? undefined : <Problems failed={failed} rateLimited={rateLimited} hrefFor={failuresHref} />}
      />
      {hasSplit ? (
        <>
          <StatTile
            tint="violet"
            icon={<ArrowDownLeft aria-hidden className="size-4 shrink-0 text-chip-tokens" />}
            label="Input tokens"
            value={formatCompact(promptTokens)}
            sub={cachedTokens === undefined ? undefined : <><span>{formatPercent(cachedTokens, promptTokens)}</span> <span>read from cache</span></>}
          />
          <StatTile tint="teal" icon={<ArrowUpRight aria-hidden className="size-4 shrink-0 text-chart-4" />} label="Output tokens" value={formatCompact(completionTokens)} />
        </>
      ) : (
        <StatTile tint="violet" icon={<Layers aria-hidden className="size-4 shrink-0 text-chip-tokens" />} label="Tokens" value={formatCompact(totals.totalTokens)} sub="Input and output" />
      )}
    </div>
  );
}

Totals.propTypes = { totals: PropTypes.object.isRequired, system: PropTypes.bool, failuresHref: PropTypes.func };

/**
 * The usage report: one filter row, four figures, the trend, and what it went
 * on by model and by key. Pass `filters` / `onFiltersChange` to share the
 * filters with something else on the page; otherwise only the period
 * (`period` / `setPeriod`) can be controlled. `variant="admin"` covers every
 * account instead of the signed-in one.
 */
export default function UsageStats({
  period,
  setPeriod,
  hidePeriodSelector = false,
  variant = "user",
  filters: controlledFilters,
  onFiltersChange,
  children,
}) {
  const shellPath = useShellPath();
  const system = variant === "admin";
  const [localFilters, setLocalFilters] = useState(() => ({ ...EMPTY_USAGE_FILTERS, period: period || "7d" }));
  const filters = useMemo(
    () => controlledFilters || { ...localFilters, period: localFilters.period === CUSTOM_PERIOD ? CUSTOM_PERIOD : period || localFilters.period },
    [controlledFilters, localFilters, period],
  );
  const setFilters = onFiltersChange || ((next) => {
    setLocalFilters(next);
    if (next.period !== CUSTOM_PERIOD) setPeriod?.(next.period);
  });

  const { sortBy, sortOrder, onSort } = useBreakdownSort();
  const { report, keyOptions, hasKeys, everUsed, error, fetching, retry } = useUsageReport({ filters, sortBy, sortOrder, system });
  const loading = !report && !error;

  const modelFacets = useMemo(
    () => ({ models: (report?.ranking || []).filter((id) => id !== "other").map((id) => ({ value: id, label: id })) }),
    [report],
  );
  // System scope cannot be narrowed to one key by the API, so the control is not offered there.
  const fields = [...(hidePeriodSelector ? [] : ["period"]), ...(system ? [] : ["apiKey"]), "model", ...(controlledFilters ? ["status"] : [])];

  const failuresHref = system ? undefined : (status) => {
    const params = new URLSearchParams({ period: filters.period, status });
    if (filters.apiKeyId) params.set("keyId", filters.apiKeyId);
    return `/dashboard/logs?${params}`;
  };

  if (!loading && !error && !everUsed && !system) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <EmptyState
          icon="monitoring"
          title="No usage yet"
          description={hasKeys
            ? "Send a request with one of your keys and its cost, tokens and model show up here."
            : "Create an API key, send a request with it, and its cost, tokens and model show up here."}
          action={<Button asChild><Link href={shellPath("/dashboard/api-keys")}>{hasKeys ? "View API keys" : "Create a key"}</Link></Button>}
        />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-3">
        <UsageFilterBar value={filters} onChange={setFilters} facets={modelFacets} apiKeys={keyOptions} fields={fields} />
        {filters.status || filters.provider ? (
          <p className="text-sm text-muted-foreground">
            Outcome and provider narrow the request list only. Totals and breakdowns count every request.
          </p>
        ) : null}
      </div>

      {error ? (
        <Alert variant="destructive">
          <CircleX aria-hidden />
          <AlertTitle>{error.status === 404 ? "That key is not on this account" : "Usage did not load"}</AlertTitle>
          <AlertDescription>
            <p>{error.status === 404 ? "It may have been deleted. Show every key to continue." : error.message}</p>
            {error.status === 404
              ? <Button variant="outline" size="sm" className="mt-2" onClick={() => setFilters({ ...filters, apiKeyId: "" })}>Show all keys</Button>
              : <Button variant="outline" size="sm" className="mt-2" onClick={retry}>Try again</Button>}
          </AlertDescription>
        </Alert>
      ) : null}

      {error && !report ? null : (
        <>
          {loading ? (
            <Skeleton className="h-[132px] rounded-lg max-lg:h-[260px]" />
          ) : report.totals ? (
            <Totals totals={report.totals} system={system} failuresHref={failuresHref} />
          ) : (
            <Alert>
              <AlertTitle>No totals for this model in a custom range</AlertTitle>
              <AlertDescription>Custom ranges keep figures for the five busiest models. Pick a preset range to see this one.</AlertDescription>
            </Alert>
          )}
          <UsageTrendCard
            points={report?.points || []}
            series={report?.series || []}
            ranking={report?.ranking}
            model={filters.model}
            loading={loading}
            fetching={fetching}
            emptyAction={filters.period === "30d" || filters.period === "all"
              ? null
              : <Button variant="outline" onClick={() => setFilters({ ...filters, period: "30d", startDate: "", endDate: "" })}>Show the last 30 days</Button>}
          />
          <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
            <UsageBreakdownCard
              title="By model"
              nameLabel="Model"
              rows={report?.models || []}
              loading={loading}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={onSort}
              selected={filters.model}
              onSelect={(model) => setFilters({ ...filters, model })}
              emptyText="No model was called in this period."
            />
            <UsageBreakdownCard
              title="By key"
              nameLabel="Key"
              rows={report?.keys || []}
              loading={loading}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={onSort}
              selected={filters.apiKeyId}
              onSelect={(apiKeyId) => setFilters({ ...filters, apiKeyId })}
              showLastUsed
              emptyText="No keys on this account yet."
            />
          </div>
        </>
      )}
      {/* A missing key fails every request on the page the same way; saying it once is enough. */}
      {error?.status === 404 ? null : children}
    </div>
  );
}

UsageStats.propTypes = {
  children: PropTypes.node,
  period: PropTypes.string,
  setPeriod: PropTypes.func,
  hidePeriodSelector: PropTypes.bool,
  variant: PropTypes.oneOf(["user", "admin"]),
  filters: PropTypes.object,
  onFiltersChange: PropTypes.func,
};
