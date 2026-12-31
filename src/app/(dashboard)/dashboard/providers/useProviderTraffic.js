import { useEffect, useState } from "react";
import { requestJson } from "./request";

/** The window every figure in a provider list covers. */
export const TRAFFIC_PERIOD = "7d";

const readSystemStats = () => requestJson(`/api/usage/stats?scope=system&period=${TRAFFIC_PERIOD}`);

/** Where the requests behind a provider's figure are listed. Wrap it in `shellPath`. */
export const requestsPath = (providerId, { period = TRAFFIC_PERIOD, ...filters } = {}) =>
  `/dashboard/activity?${new URLSearchParams({ tab: "requests", provider: providerId, period, ...filters })}`;

/**
 * Requests and cost of every provider, and of every connection, over the last 7 days.
 * Null until they are in, and after a failure: the lists work without figures.
 */
export function useTraffic() {
  const [traffic, setTraffic] = useState(null);
  useEffect(() => {
    let cancelled = false;
    readSystemStats()
      .then((stats) => {
        if (cancelled) return;
        const byConnection = {};
        // The report splits a connection by model; a row wants the sum.
        for (const { connectionId, requests, cost, lastUsed } of Object.values(stats.byAccount || {})) {
          const total = byConnection[connectionId] ??= { requests: 0, cost: 0, lastUsed: "" };
          total.requests += Number(requests) || 0;
          total.cost += Number(cost) || 0;
          if (lastUsed > total.lastUsed) total.lastUsed = lastUsed;
        }
        setTraffic({ byProvider: stats.byProvider || {}, byConnection });
      })
      .catch((error) => console.warn("Could not load provider traffic:", error.message));
    return () => { cancelled = true; };
  }, []);
  return traffic;
}

/** What one provider was used for in a period: totals, outcome, daily points, models and accounts. */
export function useProviderBreakdown(providerId, period) {
  const [state, setState] = useState({ key: "", breakdown: null, error: "" });
  const key = `${providerId}|${period}`;
  useEffect(() => {
    let cancelled = false;
    requestJson(`/api/usage/breakdown?${new URLSearchParams({ type: "provider", id: providerId, period })}`, {}, "Could not load usage")
      .then((breakdown) => { if (!cancelled) setState({ key, breakdown, error: "" }); })
      .catch((error) => { if (!cancelled) setState({ key, breakdown: null, error: error.message }); });
    return () => { cancelled = true; };
  }, [key, providerId, period]);
  // The previous period stays on screen until the next one is in.
  return { ...state, loading: state.key !== key };
}
