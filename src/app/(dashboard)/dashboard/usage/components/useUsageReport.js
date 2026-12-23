"use client";

import { useEffect, useMemo, useState } from "react";
import { normalizeUsageChartPoints, normalizeUsageChartSeries } from "@/shared/utils/usageChart";
import { CUSTOM_PERIOD } from "@/shared/components/UsageFilterBar";
import {
  keyGroups,
  modelGroups,
  seriesGroups,
  seriesTotals,
  sliceDays,
  sortRows,
  statsTotals,
} from "./usageReport";

async function getJson(path, params, signal) {
  const response = await fetch(`${path}?${new URLSearchParams(params)}`, { cache: "no-store", signal });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || "Usage did not load");
    error.status = response.status;
    throw error;
  }
  return body;
}

const chartOf = (payload) => ({ points: normalizeUsageChartPoints(payload), series: normalizeUsageChartSeries(payload) });

/** Everything the report needs for one combination of period and key. */
async function loadReport({ period, apiKeyId, system }, signal) {
  const scope = system ? { scope: "system" } : {};
  const keyFilter = apiKeyId ? { apiKeyId } : {};
  const keys = (await getJson("/api/usage/keys", { period: "all", ...scope }, signal)).keys || [];

  if (period === CUSTOM_PERIOD) {
    const chart = chartOf(await getJson("/api/usage/chart", { period: "all", ...scope, ...keyFilter }, signal));
    // System scope ignores a key filter, so a per-key day series only exists for the account's own keys.
    const perKey = system ? [] : await Promise.all(
      keys.filter((key) => key.requests > 0).map(async (key) => ({
        key,
        ...chartOf(await getJson("/api/usage/chart", { period: "all", apiKeyId: key.keyId }, signal)),
      })),
    );
    return { period, apiKeyId, keys, chart, perKey };
  }

  const [stats, keyStats, chartPayload] = await Promise.all([
    getJson("/api/usage/stats", { period, ...scope }, signal),
    apiKeyId ? getJson("/api/usage/stats", { period, keyId: apiKeyId }, signal) : null,
    getJson("/api/usage/chart", { period, ...scope, ...keyFilter }, signal),
  ]);
  return { period, apiKeyId, keys, stats, keyStats, chart: chartOf(chartPayload) };
}

/**
 * Totals, trend, and the by-model / by-key breakdowns for a filter set.
 *
 * Each breakdown ignores its own filter: with a key selected the key list still
 * shows every key, so the selection can be compared and changed in place.
 */
export function useUsageReport({ filters, sortBy, sortOrder, system = false }) {
  const { period, startDate = "", endDate = "", apiKeyId = "", model = "" } = filters;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${period}|${apiKeyId}|${system}|${attempt}`;
  const [settledKey, setSettledKey] = useState("");
  const fetching = settledKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    loadReport({ period, apiKeyId, system }, controller.signal)
      .then((next) => {
        setData(next);
        setError(null);
        setSettledKey(requestKey);
      })
      .catch((reason) => {
        if (reason?.name === "AbortError") return;
        setError(reason);
        setSettledKey(requestKey);
      });
    return () => controller.abort();
  }, [period, apiKeyId, system, requestKey]);

  const report = useMemo(() => {
    if (!data) return null;
    const { keys, chart, perKey } = data;
    if (data.period === CUSTOM_PERIOD) {
      const points = sliceDays(chart.points, startDate, endDate);
      const models = sortRows(seriesGroups(points, chart.series), sortBy, sortOrder);
      const keyRows = perKey.map(({ key, points: keyPoints, series }) => ({
        id: key.keyId,
        name: key.keyName,
        ...(seriesTotals(sliceDays(keyPoints, startDate, endDate), series, model) || { requests: 0, cost: 0, totalTokens: 0 }),
      }));
      const listed = new Set(keyRows.map((row) => row.id));
      const unused = keys.filter((key) => !listed.has(key.keyId)).map((key) => ({ id: key.keyId, name: key.keyName, requests: 0, cost: 0, totalTokens: 0 }));
      return {
        points,
        series: chart.series,
        ranking: chart.series.map((item) => item.id),
        totals: seriesTotals(points, chart.series, model),
        models,
        keys: [...sortRows(keyRows, sortBy, sortOrder), ...unused],
      };
    }
    const scoped = data.keyStats || data.stats;
    return {
      points: chart.points,
      series: chart.series,
      ranking: modelGroups(data.stats, "requests", "desc").map((row) => row.id),
      totals: statsTotals(scoped, model),
      models: modelGroups(scoped, sortBy, sortOrder),
      keys: keyGroups(data.stats, keys, model, sortBy, sortOrder),
    };
  }, [data, startDate, endDate, model, sortBy, sortOrder]);

  const keyOptions = useMemo(
    () => (data?.keys || []).map((key) => ({ value: key.keyId, label: key.keyName || "Unnamed key" })),
    [data],
  );

  return {
    report,
    keyOptions,
    hasKeys: (data?.keys || []).length > 0,
    everUsed: (data?.keys || []).some((key) => key.requests > 0),
    error,
    fetching,
    retry: () => setAttempt((value) => value + 1),
  };
}
