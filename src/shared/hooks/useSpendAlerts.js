"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The account's own spend thresholds. The top bar, the home chart and the setup
 * card read them at once, so one module-level store holds the single request.
 */
const EMPTY = { alerts: null, error: "" };
let snapshot = EMPTY;
let inflight = null;
const listeners = new Set();

function emit(next) {
  snapshot = next;
  for (const listener of listeners) listener();
}

async function request(options) {
  const response = await fetch("/api/account/alerts", { cache: "no-store", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Your spend alerts did not load");
  return data;
}

export function reloadSpendAlerts() {
  inflight ??= request()
    .then((alerts) => emit({ alerts, error: "" }))
    .catch((reason) => emit({ ...snapshot, error: reason.message }))
    .finally(() => { inflight = null; });
  return inflight;
}

export async function saveSpendAlerts(value) {
  const alerts = await request({
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  emit({ alerts, error: "" });
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getSnapshot = () => snapshot;
const getServerSnapshot = () => EMPTY;

export function useSpendAlerts(enabled = true) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => {
    if (enabled && !snapshot.alerts) reloadSpendAlerts();
  }, [enabled]);
  return state;
}
