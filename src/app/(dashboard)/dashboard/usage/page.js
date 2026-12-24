"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import PropTypes from "prop-types";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import UsageStats from "@/shared/components/UsageStats";
import { CUSTOM_PERIOD } from "@/shared/components/UsageFilterBar";
import { USAGE_PERIOD_VALUES } from "@/shared/constants/usagePeriods";
import { Skeleton } from "@/shared/components/ui/skeleton";
import RequestDetailsTab from "./components/RequestDetailsTab";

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

export default function UsagePage({ variant = "user" }) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-lg" />}>
      <UsageContent variant={variant} />
    </Suspense>
  );
}

UsagePage.propTypes = { variant: PropTypes.oneOf(["user", "admin"]) };

function UsageContent({ variant }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const requestsRef = useRef(null);
  const query = searchParams.toString();
  const filters = useMemo(() => readFilters(new URLSearchParams(query)), [query]);
  // `?tab=details` is the older link to the request list, now the last section of this page.
  const jumpToRequests = searchParams.get("tab") === "details";

  const setFilters = useCallback((next) => {
    const params = new URLSearchParams(query);
    params.set("period", next.period);
    for (const [name, param] of Object.entries(PARAMS)) {
      const value = next.period !== CUSTOM_PERIOD && (name === "startDate" || name === "endDate") ? "" : next[name];
      if (value) params.set(param, value);
      else params.delete(param);
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, query, router]);

  useEffect(() => {
    if (!jumpToRequests || !requestsRef.current) return undefined;
    const node = requestsRef.current;
    const jump = () => node.scrollIntoView({ block: "start" });
    jump();
    // The report above grows as it loads and would push the list back out of view.
    const observer = new ResizeObserver(jump);
    observer.observe(document.body);
    const stop = () => observer.disconnect();
    const timer = setTimeout(stop, 4000);
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    window.addEventListener("keydown", stop, { once: true });
    return () => {
      clearTimeout(timer);
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [jumpToRequests]);

  return (
    <UsageStats filters={filters} onFiltersChange={setFilters} variant={variant}>
      <div ref={requestsRef} className="min-w-0 scroll-mt-24">
        <RequestDetailsTab filters={filters} onFiltersChange={setFilters} />
      </div>
    </UsageStats>
  );
}

UsageContent.propTypes = { variant: PropTypes.string };
