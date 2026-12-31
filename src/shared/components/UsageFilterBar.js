"use client";

import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { USAGE_PERIODS, getUsagePeriodLabel, getUsagePeriodStartIso } from "@/shared/constants/usagePeriods";
import { Button } from "@/shared/components/ui/button";

/** Sentinel period meaning "use startDate/endDate instead of a rolling window". */
export const CUSTOM_PERIOD = "custom";

export const EMPTY_USAGE_FILTERS = {
  period: "24h",
  startDate: "",
  endDate: "",
  model: "",
  provider: "",
  status: "",
  userId: "",
  apiKeyId: "",
};

const STATUS_LABELS = { success: "Succeeded", error: "Failed", rate_limited: "Rate limited" };

const CONTROL_CLASS = cn(
  "h-8 w-full max-w-full appearance-none truncate rounded-md border border-input bg-control shadow-lift max-md:h-9 pl-3 pr-8 text-sm text-foreground outline-none transition-colors hover:border-foreground/40",
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35",
  "disabled:cursor-not-allowed disabled:opacity-50",
);
const DATE_CLASS = cn(
  "h-8 min-w-0 rounded-md border border-input bg-control shadow-lift max-md:h-9 px-2.5 text-sm text-foreground outline-none transition-colors hover:border-foreground/40",
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35",
);

/** Every filter that narrows rows, as opposed to the time window. */
const NARROWING_KEYS = ["model", "provider", "status", "userId", "apiKeyId"];

/** A range bound is a local day ("2026-10-01") or, when linked from a chart bar, an exact moment. */
const isMoment = (value) => /^\d{4}-\d{2}-\d{2}T/.test(value || "");

/** The local calendar day in the shape a date input takes. `toISOString` would give the UTC day. */
function localDay(time = Date.now()) {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Where a custom range starts from: the last seven days, today included. */
export const lastWeekRange = () => ({ startDate: localDay(Date.now() - 6 * 86400000), endDate: localDay() });

/** A range bound → ISO. A day covers its first or last moment. */
function dayToIso(day, endOfDay) {
  if (!day) return "";
  const date = new Date(isMoment(day) ? day : `${day}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/**
 * Filter state → API query params. Rolling periods become `period` (when the
 * endpoint takes one) or a computed `startDate`; a custom range becomes
 * `startDate`/`endDate` covering whole local days.
 * @param {object} filters
 * @param {object} [options]
 * @param {boolean} [options.periodParam=true] send `period`; false → derive startDate
 */
export function usageFiltersToParams(filters, { periodParam = true } = {}) {
  const params = {};
  if (filters.period === CUSTOM_PERIOD) {
    const start = dayToIso(filters.startDate, false);
    const end = dayToIso(filters.endDate, true);
    if (start) params.startDate = start;
    if (end) params.endDate = end;
    if (periodParam) params.period = "all";
  } else if (periodParam) {
    params.period = filters.period || "all";
  } else {
    const start = getUsagePeriodStartIso(filters.period || "all");
    if (start) params.startDate = start;
  }
  for (const key of NARROWING_KEYS) {
    if (filters[key]) params[key] = filters[key];
  }
  return params;
}

/** "Dec 31, 08:00 – 09:00", with both dates when the range crosses midnight. */
function formatMoments(startDate, endDate) {
  const time = { hour: "2-digit", minute: "2-digit", hour12: false };
  const full = { month: "short", day: "numeric", ...time };
  const start = new Date(dayToIso(startDate, false) || NaN);
  // Bars end a millisecond before the next one starts; print the round time.
  const end = new Date(new Date(dayToIso(endDate, true) || NaN).getTime() + 1);
  const sameDay = localDay(start) === localDay(end.getTime() - 1);
  const print = (date, format) => (Number.isNaN(date.getTime()) ? "…" : date.toLocaleString([], format));
  return `${print(start, full)} – ${print(end, sameDay ? time : full)}`;
}

/** How many non-period filters are narrowing the result. */
export function countActiveUsageFilters(filters) {
  return NARROWING_KEYS.filter((key) => Boolean(filters[key])).length;
}

/**
 * Loads filter options for the caller's scope from /api/usage/facets.
 * @param {object} [options]
 * @param {"own"|"system"} [options.scope="own"]
 * @param {string} [options.userId] admin: one account's options
 * @param {boolean} [options.enabled=true] false when the caller has its own options
 */
export function useUsageFacets({ scope = "own", userId = "", enabled = true } = {}) {
  const [facets, setFacets] = useState({ models: [], providers: [], statuses: [] });
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (scope === "system") params.set("scope", "system");
    if (userId) params.set("userId", userId);
    fetch(`/api/usage/facets?${params}`, { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => { if (data) setFacets(data); })
      // Options are a convenience; the filter bar still works with empty lists.
      .catch(() => {});
    return () => controller.abort();
  }, [scope, userId, enabled]);
  return facets;
}

function FilterSelect({ label, value, onChange, options, allLabel, unlistedLabel, className }) {
  // A linked filter can name something outside the option list; keep it visible.
  const known = !value || options.some((option) => option.value === value);
  return (
    <label className={cn("relative inline-flex min-w-0 sm:shrink-0", className)}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(CONTROL_CLASS, value && "border-foreground font-semibold")}
      >
        <option value="">{allLabel}</option>
        {known ? null : <option value={value}>{unlistedLabel || value}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.count ? `${option.label} (${option.count.toLocaleString()})` : option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </label>
  );
}

FilterSelect.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.string, label: PropTypes.string, count: PropTypes.number })).isRequired,
  allLabel: PropTypes.string.isRequired,
  unlistedLabel: PropTypes.string,
  className: PropTypes.string,
};

/**
 * Period, key, model, provider, outcome and account filters in one row.
 * Controlled: `value` is the whole filter
 * object and `onChange` receives the next one.
 */
export default function UsageFilterBar({
  value,
  onChange,
  facets,
  fields = ["period", "model", "provider", "status"],
  users = [],
  apiKeys = [],
  periodOptions = USAGE_PERIODS,
  allowCustomRange = true,
  className,
  trailing,
}) {
  const show = (field) => fields.includes(field);
  const set = (patch) => onChange({ ...value, ...patch });
  const isCustom = value.period === CUSTOM_PERIOD;
  // An hour picked on a chart does not fit two date inputs, so it shows as a filter to remove.
  const isMoments = isCustom && (isMoment(value.startDate) || isMoment(value.endDate));

  const providerLabels = useMemo(() => labelMap(facets?.providers), [facets]);

  // A deep link can carry a provider on a page that has no provider control; it still has to be visible and removable.
  const strayProvider = !show("provider") && value.provider ? value.provider : "";
  const activeCount = countActiveUsageFilters(value);

  const clearAll = () => set({ model: "", provider: "", status: "", userId: "", apiKeyId: "" });
  const today = localDay();

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="grid min-w-0 grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        {show("period") && (
          <label className={cn("relative inline-flex min-w-0 sm:shrink-0", isCustom && "max-sm:col-span-2")}>
            <span className="sr-only">Time range</span>
            <select
              value={value.period}
              onChange={(event) => {
                const period = event.target.value;
                // Opening a custom range starts from the last week so both inputs have a value.
                if (period === CUSTOM_PERIOD && !value.startDate) {
                  set({ period, ...lastWeekRange() });
                } else {
                  set({ period });
                }
              }}
              className={cn(CONTROL_CLASS, "font-semibold")}
            >
              {periodOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
              {allowCustomRange && <option value={CUSTOM_PERIOD}>Custom range</option>}
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </label>
        )}
        {isMoments ? (
          <FilterChip
            label="Time"
            value={formatMoments(value.startDate, value.endDate)}
            onRemove={() => set({ period: "24h", startDate: "", endDate: "" })}
            className="max-sm:col-span-2"
          />
        ) : null}
        {(show("period") || show("range")) && isCustom && !isMoments && (
          <div className="flex min-w-0 items-center gap-2 max-sm:col-span-2">
            <input
              type="date"
              aria-label="From"
              value={value.startDate}
              max={value.endDate || today}
              onChange={(event) => set({ startDate: event.target.value })}
              className={cn(DATE_CLASS, "max-sm:flex-1")}
            />
            <span className="text-sm text-muted-foreground">to</span>
            <input
              type="date"
              aria-label="To"
              value={value.endDate}
              min={value.startDate || undefined}
              max={today}
              onChange={(event) => set({ endDate: event.target.value })}
              className={cn(DATE_CLASS, "max-sm:flex-1")}
            />
          </div>
        )}
        {show("user") && (
          <FilterSelect label="Account" value={value.userId || ""} onChange={(userId) => set({ userId })} options={users} allLabel="All accounts" unlistedLabel="Selected account" className="sm:max-w-[200px]" />
        )}
        {show("apiKey") && (
          <FilterSelect label="API key" value={value.apiKeyId || ""} onChange={(apiKeyId) => set({ apiKeyId })} options={apiKeys} allLabel="All keys" unlistedLabel="Selected key" className="sm:max-w-[200px]" />
        )}
        {show("model") && (
          <FilterSelect label="Model" value={value.model || ""} onChange={(model) => set({ model })} options={facets?.models || []} allLabel="All models" className="sm:max-w-[240px]" />
        )}
        {show("provider") && (
          <FilterSelect label="Provider" value={value.provider || ""} onChange={(provider) => set({ provider })} options={facets?.providers || []} allLabel="All providers" className="sm:max-w-[200px]" />
        )}
        {show("status") && (
          <FilterSelect
            label="Outcome"
            value={value.status || ""}
            onChange={(status) => set({ status })}
            options={(facets?.statuses?.length ? facets.statuses : Object.entries(STATUS_LABELS).map(([v, l]) => ({ value: v, label: l })))}
            allLabel="Any outcome"
          />
        )}
        {strayProvider ? (
          <FilterChip label="Provider" value={providerLabels[strayProvider] || strayProvider} onRemove={() => set({ provider: "" })} className="sm:max-w-[240px]" />
        ) : null}
        {activeCount > 0 ? (
          <Button variant="ghost" onClick={clearAll} className="max-sm:justify-self-start">Clear filters</Button>
        ) : null}
        {trailing ? <div className="flex items-center gap-2 max-sm:col-span-2 sm:ml-auto">{trailing}</div> : null}
      </div>
    </div>
  );
}

/** A filter that has no control of its own here: visible, and removable. */
function FilterChip({ label, value, onRemove, className }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter ${label}: ${value}`}
      className={cn("inline-flex h-8 min-w-0 items-center gap-1.5 rounded-md bg-secondary pl-3 pr-2.5 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60 max-md:h-9", className)}
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="truncate font-semibold">{value}</span>
      <X aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

FilterChip.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onRemove: PropTypes.func.isRequired,
  className: PropTypes.string,
};

function labelMap(options) {
  return Object.fromEntries((options || []).map((option) => [option.value, option.label]));
}

UsageFilterBar.propTypes = {
  value: PropTypes.shape({
    period: PropTypes.string,
    startDate: PropTypes.string,
    endDate: PropTypes.string,
    model: PropTypes.string,
    provider: PropTypes.string,
    status: PropTypes.string,
    userId: PropTypes.string,
    apiKeyId: PropTypes.string,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  facets: PropTypes.shape({ models: PropTypes.array, providers: PropTypes.array, statuses: PropTypes.array }),
  fields: PropTypes.arrayOf(PropTypes.oneOf(["period", "range", "model", "provider", "status", "user", "apiKey"])),
  users: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })),
  apiKeys: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })),
  periodOptions: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })),
  allowCustomRange: PropTypes.bool,
  className: PropTypes.string,
  trailing: PropTypes.node,
};

/** Human label for a filter's time window, for headings and empty states. */
export function describeUsageWindow(filters) {
  if (filters.period === CUSTOM_PERIOD) {
    if (isMoment(filters.startDate) || isMoment(filters.endDate)) return formatMoments(filters.startDate, filters.endDate);
    return `${filters.startDate || "start"} to ${filters.endDate || "today"}`;
  }
  return getUsagePeriodLabel(filters.period);
}
