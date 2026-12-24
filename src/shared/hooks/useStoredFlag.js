"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

/** A yes/no choice kept in this browser. `null` until the person has made one. */
export function useStoredFlag(key) {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try { return window.localStorage.getItem(key); } catch { return null; }
    },
    () => null,
  );
  const set = useCallback((next) => {
    try { window.localStorage.setItem(key, next ? "1" : "0"); } catch { /* storage off: the choice lasts until reload */ }
    listeners.forEach((listener) => listener());
  }, [key]);
  return [value === null ? null : value === "1", set];
}
