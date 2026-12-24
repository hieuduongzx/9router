"use client";

import { useEffect, useState } from "react";

import { Skeleton } from "@/shared/components/ui/skeleton";
import QuickStartPanel from "../components/QuickStartPanel";
import { fetchJson } from "../components/format";

/** The connect panel on a page of its own, for links that point straight at it. */
export default function EndpointPageClient() {
  const [keys, setKeys] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchJson("/api/keys", { signal: controller.signal })
      .then((data) => setKeys(Array.isArray(data.keys) ? data.keys : []))
      .catch((error) => {
        // Without the list the panel still shows the URL and a placeholder key.
        if (error?.name !== "AbortError") setKeys([]);
      });
    return () => controller.abort();
  }, []);

  if (!keys) return <Skeleton role="status" aria-label="Loading keys" className="h-96 max-w-3xl rounded-lg" />;
  return (
    <div className="max-w-3xl rounded-lg border bg-card p-5 sm:p-6">
      <QuickStartPanel keys={keys} />
    </div>
  );
}
