"use client";

import { useEffect, useState } from "react";
import { normalizeUsageChartPoints, normalizeUsageChartSeries } from "@/shared/utils/usageChart";

const REFRESH_MS = 30000;
/** Largest page the log API serves; enough to rank who is failing. */
const FAILURE_SAMPLE = 100;

async function getJson(path, signal) {
  const response = await fetch(path, { cache: "no-store", signal });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Activity did not load");
  return body;
}

async function load(period, signal) {
  const range = `period=${encodeURIComponent(period)}`;
  const failures = (status) => getJson(`/api/usage/request-logs?${range}&status=${status}&pageSize=${FAILURE_SAMPLE}`, signal);
  const [system, stats, chart, providers, nodes, errors, limited] = await Promise.all([
    getJson(`/api/usage/system?${range}`, signal),
    getJson(`/api/usage/stats?${range}&scope=system&activityOffset=${-new Date().getTimezoneOffset()}`, signal),
    getJson(`/api/usage/chart?${range}&scope=system`, signal),
    getJson("/api/providers", signal),
    // Only names custom providers; the page is still useful without them.
    getJson("/api/provider-nodes", signal).catch((error) => {
      if (error.name === "AbortError") throw error;
      return {};
    }),
    failures("error"),
    failures("rate_limited"),
  ]);
  return {
    period,
    system,
    stats,
    chart: { points: normalizeUsageChartPoints(chart), series: normalizeUsageChartSeries(chart) },
    connections: Array.isArray(providers.connections) ? providers.connections : [],
    nodeNames: Object.fromEntries((nodes.nodes || []).map((node) => [node.id, node.name])),
    failures: [
      ...(errors.logs || []),
      ...(limited.logs || []).map((log) => ({ ...log, rateLimited: true })),
    ],
    failureTotal: (errors.pagination?.totalItems || 0) + (limited.pagination?.totalItems || 0),
  };
}

/** Totals behind the Overview and Providers tabs, refreshed quietly while the page is visible. */
export function useActivityData(period, enabled) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    let timer;
    const run = async () => {
      if (!document.hidden) {
        try {
          setData(await load(period, controller.signal));
          setError("");
        } catch (reason) {
          if (controller.signal.aborted) return;
          setError(reason.message || "Activity did not load");
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(run, REFRESH_MS);
    };
    run();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [period, enabled, attempt]);

  return { data, error, fetching: enabled && !error && data?.period !== period, retry: () => setAttempt((value) => value + 1) };
}
