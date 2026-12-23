"use client";

import { useEffect, useState } from "react";
import { summarizeProviderHealth } from "@/shared/utils/providerHealth";

/**
 * Provider connection health for the admin rail. One request a minute at most,
 * shared by the desktop rail and the phone drawer through a module cache.
 */
const HEALTH_TTL_MS = 60_000;
let healthCache = { at: 0, promise: null };

function loadProviderHealth() {
  const now = Date.now();
  if (healthCache.promise && now - healthCache.at < HEALTH_TTL_MS) return healthCache.promise;
  const promise = fetch("/api/providers", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => (data ? summarizeProviderHealth(data.connections) : null))
    .catch(() => null);
  healthCache = { at: now, promise };
  return promise;
}

export function useProviderHealth(enabled) {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    loadProviderHealth().then((summary) => {
      if (!cancelled) setHealth(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return health;
}

/** Release notice, checked for both roles: only administrators can act on it. */
export function useUpdateInfo() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/version", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setInfo(data?.hasUpdate ? data : null))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return info;
}

/** Only the admin rail has a translator-gated row, so only it asks. */
export function useTranslatorEnabled(enabled) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    fetch("/api/settings", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((settings) => setOn(Boolean(settings?.enableTranslator)))
      .catch(() => {});
    return () => controller.abort();
  }, [enabled]);
  return on;
}

/** Ctrl/Cmd+K toggles the palette. */
export function usePaletteShortcut(setOpen) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);
}
