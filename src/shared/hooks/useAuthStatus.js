"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The signed-in identity shown by the shell (header identity menu, ⌘K shell
 * switch). Several shell components need it at once, so one module-level
 * store dedupes the `/api/auth/status` request instead of each firing its own.
 *
 * Read-only presentation data: authorization is still decided server-side by
 * `dashboardGuard` and each API route — never by this value.
 *
 * `status` is "loading" until the first response settles, then "ready" (with
 * `account`, possibly null for a signed-out/anonymous session) or "error".
 * An `account-profile-updated` window event re-fetches (profile edits).
 */
const EMPTY = { status: "loading", account: null };
let snapshot = EMPTY;
let inflight = null;
let subscribed = 0;
const listeners = new Set();

function emit(next) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function toAccount(data) {
  return {
    displayName: data?.displayName || data?.oidcName || data?.oidcEmail || "",
    role: data?.role || "",
    creditCents: Number.isSafeInteger(data?.user?.creditCents) ? data.user.creditCents : null,
  };
}

function load() {
  if (inflight) return inflight;
  inflight = fetch("/api/auth/status", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) {
        emit({ status: "ready", account: null });
        return;
      }
      emit({ status: "ready", account: toAccount(await res.json()) });
    })
    .catch(() => emit({ status: "error", account: null }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

function reload() {
  load();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => EMPTY;

export function useAuthStatus() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    subscribed += 1;
    // First consumer on the page triggers the request; later ones share it.
    if (subscribed === 1 || snapshot.status === "loading") load();
    if (subscribed === 1) window.addEventListener("account-profile-updated", reload);
    return () => {
      subscribed -= 1;
      if (subscribed === 0) window.removeEventListener("account-profile-updated", reload);
    };
  }, []);

  return state;
}
