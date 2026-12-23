"use client";

import { useEffect, useState } from "react";

/** A request that starts and ends between two paints still shows for this long. */
const MIN_FLASH_MS = 400;

const IDLE = { activeProviders: [], activeRequests: [], recentRequests: null, errorProvider: "", connected: false };

/**
 * Live system state from `/api/usage/stream` (admin only).
 *
 * The stream carries two kinds of frame: `event: activity`, a small list of the
 * providers with a request in flight, sent the moment that set changes; and
 * unnamed frames with full stats, which can lag behind while totals are batched.
 * Provider highlighting follows the first, lists and counts follow the second.
 * `recentRequests` is null until the first stats frame.
 */
export function useLiveActivity(enabled) {
  const [live, setLive] = useState(IDLE);

  useEffect(() => {
    if (!enabled) return undefined;
    const stream = new EventSource("/api/usage/stream");
    const visibleUntil = new Map();
    let flashTimer = 0;
    let frame = 0;
    let queued = null;
    let lastKey = "";

    const showProviders = (active) => {
      clearTimeout(flashTimer);
      const now = performance.now();
      let next = Infinity;
      for (const id of active) {
        if (!visibleUntil.has(id)) visibleUntil.set(id, now + MIN_FLASH_MS);
      }
      for (const [id, until] of visibleUntil) {
        if (active.has(id)) continue;
        if (until <= now) visibleUntil.delete(id);
        else next = Math.min(next, until);
      }
      const activeProviders = [...visibleUntil.keys()];
      setLive((current) => (
        current.connected && current.activeProviders.join() === activeProviders.join()
          ? current
          : { ...current, connected: true, activeProviders }
      ));
      if (next < Infinity) flashTimer = setTimeout(() => showProviders(active), next - now);
    };

    const applyStats = () => {
      frame = 0;
      const data = queued;
      queued = null;
      if (!data) return;
      const patch = {
        activeRequests: data.activeRequests || [],
        recentRequests: data.recentRequests || [],
        errorProvider: data.errorProvider || "",
      };
      // Every frame repeats the full stats; skip the ones that change nothing shown here.
      const key = JSON.stringify(patch);
      if (key === lastKey) return;
      lastKey = key;
      setLive((current) => ({ ...current, ...patch, connected: true }));
    };

    stream.addEventListener("activity", (event) => {
      try {
        const providers = JSON.parse(event.data);
        if (Array.isArray(providers) && providers.every((id) => typeof id === "string")) showProviders(new Set(providers));
      } catch {
        // A malformed frame is dropped; the next one replaces it.
      }
    });
    stream.onmessage = (event) => {
      try {
        queued = JSON.parse(event.data);
        if (!frame) frame = requestAnimationFrame(applyStats);
      } catch {
        // Same as above.
      }
    };
    // In-flight state is unknown while disconnected, so nothing may stay lit. EventSource reconnects by itself.
    stream.onerror = () => {
      clearTimeout(flashTimer);
      cancelAnimationFrame(frame);
      frame = 0;
      queued = null;
      lastKey = "";
      visibleUntil.clear();
      setLive((current) => ({ ...current, activeProviders: [], activeRequests: [], errorProvider: "", connected: false }));
    };

    return () => {
      clearTimeout(flashTimer);
      cancelAnimationFrame(frame);
      stream.close();
    };
  }, [enabled]);

  return live;
}
