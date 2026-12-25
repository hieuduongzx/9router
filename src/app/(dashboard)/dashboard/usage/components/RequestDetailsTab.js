"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Download } from "lucide-react";
import CursorPagination from "@/shared/components/CursorPagination";
import EmptyState from "@/shared/components/EmptyState";
import RequestDetailDrawer from "@/shared/components/RequestDetailDrawer";
import RequestTable from "@/shared/components/RequestTable";
import RequestTableColumnSettings, { useRequestTableColumns } from "@/shared/components/RequestTableColumnSettings";
import UsageFilterBar, {
  countActiveUsageFilters,
  EMPTY_USAGE_FILTERS,
  usageFiltersToParams,
  useUsageFacets,
} from "@/shared/components/UsageFilterBar";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { formatCount } from "@/shared/components/usageFormat";
import { getCachedTokens, getCacheCreationTokens, getInputTokens, getOutputTokens } from "@/shared/utils/requestTokens";

function toRow(detail) {
  const stream = detail.request?.stream;
  return {
    id: detail.id,
    time: detail.timestamp,
    apiKey: detail.apiKeyName || "No API key",
    model: detail.model,
    status: detail.status,
    input: getInputTokens(detail.tokens),
    cached: getCachedTokens(detail.tokens),
    cacheWrite: getCacheCreationTokens(detail.tokens),
    output: getOutputTokens(detail.tokens),
    durationMs: detail.latency?.total,
    cost: detail.cost,
    // An administrator looking at an account gets listed-rate costs, with the provider.
    charged: !detail.provider,
    mode: stream === true ? "stream" : stream === false ? "sync" : "",
    source: detail,
  };
}

/**
 * One CSV cell: quoted, with embedded quotes doubled. Model and key names are
 * free text, so a leading formula character is escaped before a spreadsheet can run it.
 */
function csvCell(value) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(details) {
  // Only an administrator looking at an account is sent the provider.
  const withProvider = details.some((detail) => detail.provider);
  const header = ["time", "model", ...(withProvider ? ["provider"] : []), "api_key", "status", "input_tokens", "cached_tokens", "output_tokens", "latency_ms", "listed_cost_usd", "charged_usd", "request_id"];
  const rows = details.map((detail) => [
    new Date(detail.timestamp).toISOString(),
    detail.model || "",
    ...(withProvider ? [detail.providerName || detail.provider || ""] : []),
    detail.apiKeyName || "",
    detail.status || "",
    getInputTokens(detail.tokens),
    getCachedTokens(detail.tokens),
    getOutputTokens(detail.tokens),
    Number.isFinite(Number(detail.latency?.total)) ? Math.round(detail.latency.total) : "",
    Number.isFinite(detail.listedCost) ? detail.listedCost : "",
    Number.isFinite(detail.charge) ? detail.charge : "",
    detail.id || "",
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `requests-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * The request list for one account, newest first, with details in a drawer.
 *
 * On the Usage page the filters belong to the page (`filters` /
 * `onFiltersChange`). Elsewhere the list owns them and starts from `period`.
 *
 * @param {object} props
 * @param {string} [props.period] initial (or, with showPeriodFilter=false, fixed) time range
 * @param {boolean} [props.showPeriodFilter] let the list own its time range, including custom dates
 */
export default function RequestDetailsTab({
  period = "all",
  apiKeyId = "all",
  userId = "",
  showPeriodFilter = true,
  filters: controlledFilters,
  onFiltersChange,
}) {
  const controlled = Boolean(controlledFilters);
  const facets = useUsageFacets({ userId, enabled: !controlled });
  const [localFilters, setLocalFilters] = useState({ ...EMPTY_USAGE_FILTERS, period });
  // The parent's period wins whenever it changes (the account page drives it).
  const [lastPeriodProp, setLastPeriodProp] = useState(period);
  if (period !== lastPeriodProp) {
    setLastPeriodProp(period);
    setLocalFilters((previous) => ({ ...previous, period, startDate: "", endDate: "" }));
  }
  const filters = controlledFilters || localFilters;
  const setFilters = onFiltersChange || setLocalFilters;
  const activeCount = countActiveUsageFilters(filters);

  const { columns, visibility } = useRequestTableColumns("history");
  const visibleColumns = columns.filter((column) => visibility[column.id] !== false);
  const [details, setDetails] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, totalItems: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const filterKey = JSON.stringify([filters.period, filters.startDate, filters.endDate, filters.model, filters.provider, filters.status, filters.apiKeyId, apiKeyId, userId]);
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    if (pagination.page !== 1) setPagination((previous) => ({ ...previous, page: 1 }));
  }

  const fetchDetails = useCallback(async (signal) => {
    setLoading(true);
    try {
      // Converted here, not at render: a rolling window's start is "now minus N",
      // so a render-time string would change every render and refetch forever.
      const params = new URLSearchParams({
        ...usageFiltersToParams(filters, { periodParam: false }),
        page: String(pagination.page),
        pageSize: String(pagination.pageSize),
      });
      if (userId) params.set("userId", userId);
      if (apiKeyId && apiKeyId !== "all") params.set("apiKeyId", apiKeyId);

      const response = await fetch(`/api/usage/request-details?${params}`, { cache: "no-store", signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The server did not answer");
      setDetails(data.details || []);
      setPagination((previous) => ({ ...previous, ...data.pagination }));
      setError("");
      setLoading(false);
    } catch (reason) {
      if (reason?.name === "AbortError") return;
      setDetails([]);
      setError(reason.message || "The server did not answer");
      setLoading(false);
    }
  }, [pagination.page, pagination.pageSize, filters, userId, apiKeyId]);

  useEffect(() => {
    const controller = new AbortController();
    const id = setTimeout(() => fetchDetails(controller.signal), 0);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [fetchDetails]);

  const rows = useMemo(() => details.map(toRow), [details]);
  const activeIndex = selectedDetail ? details.findIndex((detail) => detail.id === selectedDetail.id) : -1;
  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < details.length - 1;

  const openDetail = (detail) => {
    setSelectedDetail(detail);
    setIsDrawerOpen(true);
  };
  const clearFilters = () => setFilters({ ...filters, model: "", provider: "", status: "", apiKeyId: "" });

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <div className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">
            Requests{" "}
            <span className="ml-1 text-sm font-normal text-muted-foreground">{loading && !details.length ? "" : formatCount(pagination.totalItems)}</span>
          </h2>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={details.length === 0}
              onClick={() => downloadCsv(details)}
              title="Download the rows on this page"
            >
              <Download aria-hidden />
              CSV
            </Button>
            <RequestTableColumnSettings table="history" className="max-md:hidden" />
          </div>
        </div>
        {controlled ? null : (
          <UsageFilterBar
            value={filters}
            onChange={setFilters}
            facets={facets}
            fields={showPeriodFilter ? ["period", "model", "provider", "status"] : ["model", "provider", "status"]}
          />
        )}
      </div>

      {error ? (
        <EmptyState
          title="Requests did not load"
          description={error}
          action={<Button variant="outline" onClick={() => fetchDetails()}>Try again</Button>}
        />
      ) : !loading && details.length === 0 ? (
        <EmptyState
          title={activeCount ? "No request matches these filters" : "No requests in this period"}
          description={activeCount
            ? "Clear the filters or pick a longer time range."
            : "Send a request with one of your keys, or pick a longer time range."}
          action={activeCount ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : null}
        />
      ) : (
        <div className={loading && details.length ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <RequestTable
            rows={rows}
            columns={visibleColumns}
            loading={loading && details.length === 0}
            onOpen={openDetail}
            caption="Requests matching the current filters"
          />
        </div>
      )}

      {details.length > 0 ? (
        <CursorPagination
          count={details.length}
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalPages={pagination.totalPages}
          onPageChange={(page) => setPagination((previous) => ({ ...previous, page }))}
          onPageSizeChange={(pageSize) => setPagination((previous) => ({ ...previous, pageSize, page: 1 }))}
          pageSizeOptions={[10, 20, 50, 100]}
          className="border-t border-border"
        />
      ) : null}

      <RequestDetailDrawer
        detail={selectedDetail}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        showProviderDetails={Boolean(selectedDetail?.provider)}
        onPrev={hasPrev ? () => setSelectedDetail(details[activeIndex - 1]) : undefined}
        onNext={hasNext ? () => setSelectedDetail(details[activeIndex + 1]) : undefined}
        hasPrev={hasPrev}
        hasNext={hasNext}
      />
    </Card>
  );
}

RequestDetailsTab.propTypes = {
  period: PropTypes.string,
  apiKeyId: PropTypes.string,
  userId: PropTypes.string,
  showPeriodFilter: PropTypes.bool,
  filters: PropTypes.object,
  onFiltersChange: PropTypes.func,
};
