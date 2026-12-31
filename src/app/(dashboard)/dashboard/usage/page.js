"use client";

import { Suspense, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { useSearchParams } from "next/navigation";
import UsageStats from "@/shared/components/UsageStats";
import { Skeleton } from "@/shared/components/ui/skeleton";
import RequestDetailsTab from "./components/RequestDetailsTab";
import { useUrlFilters } from "./components/useUrlFilters";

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
  const requestsRef = useRef(null);
  const [filters, setFilters] = useUrlFilters();
  // `?tab=details` is the older link to the request list, now the last section of this page.
  const jumpToRequests = searchParams.get("tab") === "details";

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
