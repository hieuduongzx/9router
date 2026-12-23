"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CircleX, TriangleAlert } from "lucide-react";
import CursorPagination from "./CursorPagination";
import EmptyState from "./EmptyState";
import RequestDetailDrawer, { useRequestDetailDrawer } from "./RequestDetailDrawer";
import RequestTableColumnSettings, { useRequestTableColumns } from "./RequestTableColumnSettings";
import RequestTable from "./RequestTable";
import Toggle from "./Toggle";
import UsageFilterBar, { countActiveUsageFilters, useUsageFacets } from "./UsageFilterBar";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { formatCount } from "./usageFormat";

function toRow(log) {
  return {
    id: log.detailId,
    time: log.timestamp,
    account: log.username,
    email: log.email,
    apiKey: log.apiKeyName || "No API key",
    model: log.model,
    provider: log.providerName || log.provider,
    status: log.status,
    input: log.inputTokens,
    cached: log.cachedTokens,
    cacheWrite: log.cacheCreationTokens,
    output: log.outputTokens,
    durationMs: log.timingMs,
    cost: log.cost,
    mode: log.mode,
    source: log,
  };
}

/** Filters the log keeps in the URL, so a filtered view can be linked and reloaded. */
const URL_FILTER_KEYS = ["userId", "model", "provider", "status"];

/** Keyless rows have no owner; these sentinels let the account filter reach them. */
const SYSTEM_ACCOUNT_OPTIONS = [
  { value: "__local__", label: "Local, no key" },
  { value: "__unassigned__", label: "Keys without an owner" },
];

function useAccountOptions() {
  const [options, setOptions] = useState(SYSTEM_ACCOUNT_OPTIONS);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/users?period=24h", { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data?.users) return;
        const accounts = data.users
          .map((user) => ({ value: user.id, label: user.username || user.email || user.id }))
          .sort((a, b) => a.label.localeCompare(b.label));
        setOptions([...accounts, ...SYSTEM_ACCOUNT_OPTIONS]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return options;
}

export default function RequestLogger({ period = "all", expanded = false, onToggleExpanded }) {
  const { columns, visibility } = useRequestTableColumns("activity");
  const visibleColumns = columns.filter((column) => visibility[column.id] !== false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const facets = useUsageFacets({ scope: "system" });
  const accountOptions = useAccountOptions();
  const filters = useMemo(() => {
    const next = { period };
    for (const key of URL_FILTER_KEYS) next[key] = searchParams.get(key) || "";
    return next;
  }, [period, searchParams]);
  const filterKey = URL_FILTER_KEYS.map((key) => filters[key]).join("|");
  const activeFilterCount = countActiveUsageFilters(filters);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 50,
    totalItems: 0,
    totalPages: 0,
  });
  const {
    closeDetail,
    detailError,
    isDrawerOpen,
    loadingDetailId,
    selectedDetail,
    viewDetail,
  } = useRequestDetailDrawer();

  const activeLogIndex = selectedDetail ? logs.findIndex((l) => l.detailId === selectedDetail.id) : -1;
  const hasPrevLog = activeLogIndex > 0;
  const hasNextLog = activeLogIndex >= 0 && activeLogIndex < logs.length - 1;

  // A new filter combination starts from the first page; staying on page 7 of
  // the old result usually lands past the end of the new one.
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const setFilters = useCallback((next) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of URL_FILTER_KEYS) {
      if (next[key]) params.set(key, next[key]);
      else params.delete(key);
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  const fetchLogs = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const params = new URLSearchParams({
        period,
        page: String(page),
        pageSize: String(pageSize),
      });
      for (const key of URL_FILTER_KEYS) {
        if (filters[key]) params.set(key, filters[key]);
      }
      const response = await fetch(`/api/usage/request-logs?${params}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load request logs");
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setError("");
      if (data.pagination) {
        setPagination(data.pagination);
        if (data.pagination.page !== page) setPage(data.pagination.page);
      }
    } catch (fetchError) {
      // A background refresh keeps the last good page instead of blanking it;
      // an explicit load must not show stale rows as if they matched.
      if (showLoading) setLogs([]);
      setError(fetchError.message || "Unable to load request logs");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [page, pageSize, period, filters, setPage]);

  useEffect(() => {
    const id = setTimeout(fetchLogs, 0);
    return () => clearTimeout(id);
  }, [fetchLogs]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    // Waits for each answer before the next round: on a slow server a fixed interval
    // piles up requests until the browser has no connection left to open a detail.
    let timer;
    let stopped = false;
    const next = () => {
      timer = setTimeout(async () => {
        if (!document.hidden) await fetchLogs(false);
        if (!stopped) next();
      }, 3000);
    };
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [autoRefresh, fetchLogs]);

  const rows = useMemo(() => logs.map(toRow), [logs]);

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <div className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">
            Requests{" "}
            <span className="ml-1 text-sm font-normal text-muted-foreground">{loading && !logs.length ? "" : formatCount(pagination.totalItems)}</span>
          </h2>
          <div className="flex items-center gap-3">
            <Toggle size="sm" checked={autoRefresh} onChange={setAutoRefresh} label="Live" title="Refresh every 3 seconds" />
            <RequestTableColumnSettings table="activity" className="max-md:hidden" />
            {onToggleExpanded ? (
              <Button variant="outline" size="sm" onClick={onToggleExpanded} aria-pressed={expanded}>
                {expanded ? "Show overview" : "Expand requests"}
              </Button>
            ) : null}
          </div>
        </div>
        <UsageFilterBar
          value={filters}
          onChange={setFilters}
          facets={facets}
          users={accountOptions}
          fields={["user", "model", "provider", "status"]}
        />
      </div>

      {error && !loading && logs.length > 0 ? (
        <Alert variant="warning" className="m-4 w-auto">
          <TriangleAlert aria-hidden />
          <AlertTitle>The list stopped refreshing</AlertTitle>
          <AlertDescription><span>{error}.</span> <span>These are the last requests that loaded.</span></AlertDescription>
        </Alert>
      ) : null}
      {detailError ? (
        <Alert variant="destructive" className="m-4 w-auto">
          <CircleX aria-hidden />
          <AlertTitle>That request did not open</AlertTitle>
          <AlertDescription>{detailError}</AlertDescription>
        </Alert>
      ) : null}

      {error && logs.length === 0 && !loading ? (
        <EmptyState
          title="Requests did not load"
          description={error}
          action={<Button variant="outline" onClick={() => fetchLogs()}>Try again</Button>}
        />
      ) : !loading && logs.length === 0 ? (
        <EmptyState
          title={activeFilterCount ? "No request matches these filters" : "No requests in this period"}
          description={activeFilterCount
            ? "Clear the filters or pick a longer time range."
            : "Requests appear here as they come in, as long as request logging is on in Settings."}
          action={activeFilterCount ? <Button variant="outline" onClick={() => setFilters({})}>Clear filters</Button> : null}
        />
      ) : (
        <RequestTable
          rows={rows}
          columns={visibleColumns}
          loading={loading && logs.length === 0}
          busyId={loadingDetailId}
          onOpen={viewDetail}
          caption="Requests from every account in this period"
        />
      )}

      {logs.length > 0 ? (
        <CursorPagination
          count={logs.length}
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          onPageSizeChange={(value) => {
            setPage(1);
            setPageSize(value);
          }}
          pageSizeOptions={[10, 30, 50, 100]}
          className="border-t border-border"
        />
      ) : null}

      <RequestDetailDrawer
        detail={selectedDetail}
        isOpen={isDrawerOpen}
        onClose={closeDetail}
        providerName={selectedDetail?.providerName || selectedDetail?.provider}
        onPrev={hasPrevLog ? () => viewDetail(logs[activeLogIndex - 1]) : undefined}
        onNext={hasNextLog ? () => viewDetail(logs[activeLogIndex + 1]) : undefined}
        hasPrev={hasPrevLog}
        hasNext={hasNextLog}
      />
    </Card>
  );
}

RequestLogger.propTypes = {
  period: PropTypes.string,
  expanded: PropTypes.bool,
  onToggleExpanded: PropTypes.func,
};
