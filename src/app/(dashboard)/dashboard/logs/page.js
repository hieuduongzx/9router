"use client";

import { Suspense, useEffect, useMemo, useState } from "react";

import { Skeleton } from "@/shared/components/ui/skeleton";
import UsageFilterBar from "@/shared/components/UsageFilterBar";
import RequestDetailsTab from "../usage/components/RequestDetailsTab";
import { useUrlFilters } from "../usage/components/useUrlFilters";

const FIELDS = ["period", "apiKey", "model", "status"];
/** Wide enough that a model filter does not lose options when the period gets short. */
const OPTIONS_PERIOD = "60d";

const readJson = (path, signal) => fetch(path, { cache: "no-store", signal }).then((response) => (response.ok ? response.json() : null));

/** Every request on the signed-in account's own keys. */
export default function LogsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-lg" />}>
      <Logs />
    </Suspense>
  );
}

function Logs() {
  const [filters, setFilters] = useUrlFilters();
  const [stats, setStats] = useState(null);
  const [keys, setKeys] = useState([]);

  // Filter options are a convenience: the list works without them.
  useEffect(() => {
    const controller = new AbortController();
    readJson(`/api/usage/stats?period=${OPTIONS_PERIOD}`, controller.signal).then(setStats).catch(() => {});
    readJson("/api/keys", controller.signal).then((data) => setKeys(data?.keys || [])).catch(() => {});
    return () => controller.abort();
  }, []);

  const facets = useMemo(() => {
    const models = new Set(Object.values(stats?.byModel || {}).map((entry) => String(entry.rawModel || "").trim()).filter(Boolean));
    return { models: [...models].sort((a, b) => a.localeCompare(b)).map((id) => ({ value: id, label: id })), providers: [], statuses: [] };
  }, [stats]);
  const keyOptions = useMemo(() => keys.map((key) => ({ value: key.id, label: key.name })), [keys]);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <UsageFilterBar value={filters} onChange={setFilters} facets={facets} apiKeys={keyOptions} fields={FIELDS} />
      <RequestDetailsTab filters={filters} onFiltersChange={setFilters} />
    </div>
  );
}
