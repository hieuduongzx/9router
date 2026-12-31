"use client";

import { useCallback, useEffect, useState } from "react";
import { notify } from "@/store/notificationStore";

const TEST_CONCURRENCY = 10;

const sendJson = (url, method, body) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

async function readError(response, fallback) {
  const data = await response.json().catch(() => ({}));
  return new Error(data.error || fallback);
}

/** The pool list and every request that changes it. Form saves throw, so dialogs can show the reason in place. */
export function useProxyPools() {
  const [pools, setPools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [testing, setTesting] = useState(() => new Set());
  const [progress, setProgress] = useState(null); // { current, total } while several are tested
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/proxy-pools?includeUsage=true", { cache: "no-store" });
      if (!response.ok) throw await readError(response, `HTTP ${response.status}`);
      const data = await response.json();
      setPools(data.proxyPools || []);
      setLoadError(null);
    } catch (error) {
      setLoadError(error.message || "The request failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const save = async (pool, payload) => {
    const response = await sendJson(pool ? `/api/proxy-pools/${pool.id}` : "/api/proxy-pools", pool ? "PUT" : "POST", payload);
    if (!response.ok) throw await readError(response, "The pool could not be saved");
    await reload();
    notify.success(pool ? "Pool saved" : "Pool added");
  };

  const deploy = async (relay, payload) => {
    const response = await sendJson(`/api/proxy-pools/${relay.id}-deploy`, "POST", payload);
    if (!response.ok) throw await readError(response, "The relay was not deployed");
    const data = await response.json();
    await reload();
    notify.success(data.deployUrl, "Relay deployed");
  };

  /** Adds the entries that are not in the list yet. */
  const importEntries = async (entries) => {
    const keyOf = (proxyUrl, noProxy) => `${(proxyUrl || "").trim()}|||${(noProxy || "").trim()}`;
    const known = new Set(pools.map((pool) => keyOf(pool.proxyUrl, pool.noProxy)));
    const result = { created: 0, skipped: 0, failed: 0 };
    for (const entry of entries) {
      const key = keyOf(entry.proxyUrl, "");
      if (known.has(key)) {
        result.skipped += 1;
        continue;
      }
      const response = await sendJson("/api/proxy-pools", "POST", { name: entry.name, proxyUrl: entry.proxyUrl, noProxy: "", isActive: true }).catch(() => null);
      if (response?.ok) {
        result.created += 1;
        known.add(key);
      } else {
        result.failed += 1;
      }
    }
    await reload();
    return result;
  };

  const setActive = async (pool, isActive) => {
    const apply = (value) => setPools((prev) => prev.map((item) => (item.id === pool.id ? { ...item, isActive: value } : item)));
    apply(isActive);
    const response = await sendJson(`/api/proxy-pools/${pool.id}`, "PUT", { isActive }).catch(() => null);
    if (response?.ok) return;
    apply(pool.isActive);
    notify.error(isActive ? "The pool could not be turned on" : "The pool could not be turned off");
  };

  const setManyActive = async (ids, isActive) => {
    if (!ids.length) return;
    setBusy(true);
    try {
      let failed = 0;
      for (const id of ids) {
        const response = await sendJson(`/api/proxy-pools/${id}`, "PUT", { isActive }).catch(() => null);
        if (!response?.ok) failed += 1;
      }
      await reload();
      const summary = `${isActive ? "Turned on" : "Turned off"}: ${ids.length - failed}${failed ? `. Failed: ${failed}` : ""}`;
      if (failed) notify.warning(summary);
      else notify.success(summary);
    } finally {
      setBusy(false);
    }
  };

  const removeMany = async (ids) => {
    if (!ids.length) return;
    setBusy(true);
    try {
      let deleted = 0;
      let bound = 0;
      let failed = 0;
      for (const id of ids) {
        const response = await fetch(`/api/proxy-pools/${id}`, { method: "DELETE" }).catch(() => null);
        if (response?.ok) deleted += 1;
        else if (response?.status === 409) bound += 1;
        else failed += 1;
      }
      await reload();
      const summary = [`Deleted: ${deleted}`, bound ? `still used by accounts: ${bound}` : "", failed ? `failed: ${failed}` : ""].filter(Boolean).join(", ");
      if (bound || failed) notify.warning(summary);
      else notify.success(summary);
    } finally {
      setBusy(false);
    }
  };

  /** Takes accounts off their pool, so they connect from this server again. */
  const releaseAccounts = async (connectionIds) => {
    const results = await Promise.all(connectionIds.map((id) => sendJson(`/api/providers/${id}`, "PUT", { proxyPoolId: null }).catch(() => null)));
    const failed = results.filter((response) => !response?.ok).length;
    await reload();
    if (failed) notify.warning(`${failed} of ${connectionIds.length} accounts could not be changed`);
    else notify.success("The accounts connect directly now");
  };

  /** The server turns a pool on when its test passes and off when it fails. */
  const test = async (targets) => {
    if (!targets.length || progress) return;
    const single = targets.length === 1;
    setTesting(new Set(targets.map((pool) => pool.id)));
    if (!single) setProgress({ current: 0, total: targets.length });
    const result = { passed: 0, failed: 0, untested: 0, reason: "" };
    const queue = [...targets];
    let done = 0;
    const worker = async () => {
      for (let pool = queue.shift(); pool; pool = queue.shift()) {
        try {
          const response = await fetch(`/api/proxy-pools/${pool.id}/test`, { method: "POST" });
          const data = await response.json();
          if (!response.ok) {
            result.untested += 1;
            result.reason = data.error || "";
          } else if (data.ok) {
            result.passed += 1;
          } else {
            result.failed += 1;
            result.reason = data.error || (data.status ? `HTTP ${data.status}` : "");
          }
        } catch {
          result.untested += 1;
        }
        done += 1;
        if (!single) setProgress({ current: done, total: targets.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(TEST_CONCURRENCY, targets.length) }, worker));
    await reload();
    setTesting(new Set());
    setProgress(null);

    if (single) {
      if (result.passed) notify.success("The pool answered and is turned on");
      else if (result.failed) notify.error(result.reason, "Test failed. The pool is turned off");
      else notify.error(result.reason || "The test could not run");
      return;
    }
    const summary = [
      `Passed: ${result.passed}`,
      result.failed ? `failed and turned off: ${result.failed}` : "",
      result.untested ? `not tested: ${result.untested}` : "",
    ].filter(Boolean).join(", ");
    if (result.failed || result.untested) notify.warning(summary);
    else notify.success(summary);
  };

  return { pools, loading, loadError, reload, save, deploy, importEntries, setActive, setManyActive, removeMany, releaseAccounts, test, testing, progress, busy };
}
