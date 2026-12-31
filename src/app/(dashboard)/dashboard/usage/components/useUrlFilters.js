"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { CUSTOM_PERIOD } from "@/shared/components/UsageFilterBar";
import { USAGE_PERIOD_VALUES } from "@/shared/constants/usagePeriods";

const DEFAULT_PERIOD = "7d";
const STATUSES = new Set(["success", "error", "rate_limited"]);
/** Filter name to query param. The key travels as its public id, never the secret. */
const PARAMS = {
  startDate: "startDate",
  endDate: "endDate",
  apiKeyId: "keyId",
  model: "model",
  provider: "provider",
  status: "status",
};

function readFilters(searchParams) {
  const period = searchParams.get("period");
  const filters = { period: period === CUSTOM_PERIOD || USAGE_PERIOD_VALUES.includes(period) ? period : DEFAULT_PERIOD };
  for (const [name, param] of Object.entries(PARAMS)) filters[name] = searchParams.get(param) || "";
  if (!STATUSES.has(filters.status)) filters.status = "";
  if (filters.period !== CUSTOM_PERIOD) {
    filters.startDate = "";
    filters.endDate = "";
  }
  return filters;
}

/**
 * Usage filters kept in the address, so a filtered view survives a reload and
 * other pages can link straight to it. Needs a Suspense boundary above.
 */
export function useUrlFilters() {
  const query = useSearchParams().toString();
  const pathname = usePathname();
  const filters = useMemo(() => readFilters(new URLSearchParams(query)), [query]);

  const setFilters = useCallback((next) => {
    const params = new URLSearchParams(query);
    params.set("period", next.period);
    for (const [name, param] of Object.entries(PARAMS)) {
      const value = next.period !== CUSTOM_PERIOD && (name === "startDate" || name === "endDate") ? "" : next[name];
      if (value) params.set(param, value);
      else params.delete(param);
    }
    // Same page, other rows: Next follows this without asking the server again,
    // so the controls answer at once.
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
  }, [pathname, query]);

  return [filters, setFilters];
}
