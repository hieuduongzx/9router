"use client";

import { useEffect, useState } from "react";

const SHOWN = 6;

/** The models people called most this week. Empty while loading, on a new server and after a failure. */
export function useWeekRanking() {
  const [data, setData] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/ranking/models?period=7d&sort=requests&limit=${SHOWN}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then(setData)
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return { models: Array.isArray(data?.models) ? data.models : [], total: Number(data?.totalRequests) || 0 };
}
