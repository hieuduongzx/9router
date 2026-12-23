"use client";

import { useCallback, useEffect, useState } from "react";

export const DEFAULT_HEADROOM_URL = "http://localhost:8787";

/** `active` holds the first check back until someone needs the answer. */
export function useHeadroomStatus(active) {
  const [status, setStatus] = useState({ loading: true });

  const refresh = useCallback(async () => {
    setStatus((current) => ({ ...current, loading: true }));
    try {
      const res = await fetch("/api/headroom/status", { cache: "no-store" });
      if (res.status === 403) {
        setStatus({ loading: false, restricted: true });
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "The service status could not be read");
      setStatus({ ...data, loading: false });
    } catch (error) {
      setStatus({ loading: false, error: error.message });
    }
  }, []);

  useEffect(() => { if (active) void Promise.resolve().then(refresh); }, [active, refresh]);

  return { status, refresh };
}
