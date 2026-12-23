"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { notify } from "@/store/notificationStore";
import { USAGE_SUPPORTED_PROVIDERS } from "@/shared/constants/providers";
import { AUTO_PING_SETTINGS_KEYS } from "./accounts";
import {
  AUTO_REFRESH_STORAGE_KEY,
  CLAUDE_REFRESH_INTERVAL_MS,
  CONNECTIONS_PAGE_SIZE,
  QUOTA_CACHE_KEY,
  REFRESH_INTERVAL_MS,
  buildLoadingState,
  filterQuotaStateByConnections,
  getQuotaCache,
  getQuotaVisibilityKey,
  getSafePagination,
  getSafeTotals,
  parseQuotaData,
  setQuotaCache,
} from "./utils";

const without = (state, id) => Object.fromEntries(Object.entries(state).filter(([key]) => key !== id));

const patchSettings = (body) =>
  fetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const putConnection = (id, body) =>
  fetch(`/api/providers/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** One page of upstream accounts, the quota of each, and everything that changes them. */
export function useQuotaAccounts({ providerFilter, accountFilter }) {
  const [connections, setConnections] = useState([]);
  const [providerOptions, setProviderOptions] = useState([]);
  const [totals, setTotals] = useState({ eligibleConnections: 0, providerFilteredConnections: 0 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(CONNECTIONS_PAGE_SIZE);
  const [pagination, setPagination] = useState(() => getSafePagination(null, CONNECTIONS_PAGE_SIZE));
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(null);

  const [quotaData, setQuotaData] = useState({});
  const [loading, setLoading] = useState({});
  const [errors, setErrors] = useState({});
  const [settled, setSettled] = useState(false); // every account on this page has answered once

  const [refreshingAll, setRefreshingAll] = useState(false);
  const [cycle, setCycle] = useState(0); // bumps when a full refresh ends; restarts the timer
  const [autoRefresh, setAutoRefreshState] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [autoPingConfigs, setAutoPingConfigs] = useState({ claude: {}, codex: {} });
  const [quotaVisibility, setQuotaVisibility] = useState({});

  const tickRef = useRef(0);
  const requestRef = useRef(0);

  const fetchConnections = useCallback(
    async (targetPage = page) => {
      const request = (requestRef.current += 1);
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(pageSize),
        accountStatus: accountFilter,
        sort: "priority",
      });
      if (providerFilter !== "all") params.set("provider", providerFilter);
      try {
        const response = await fetch(`/api/providers/client?${params.toString()}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        // A newer filter or page is already on its way.
        if (request !== requestRef.current) return null;
        const list = data.connections || [];
        setConnections(list);
        setProviderOptions(data.providerOptions || []);
        setPagination(getSafePagination(data.pagination, pageSize));
        setTotals(getSafeTotals(data.totals, list.length));
        setPage(data.pagination?.page || targetPage);
        setListError(null);
        return list;
      } catch (error) {
        if (request !== requestRef.current) return null;
        setListError(error.message || "The accounts did not load");
        return null;
      }
    },
    [accountFilter, page, pageSize, providerFilter],
  );

  const fetchQuota = useCallback(async (connectionId, provider, { force = false } = {}) => {
    setLoading((prev) => ({ ...prev, [connectionId]: true }));
    try {
      const response = await fetch(`/api/usage/${connectionId}${force ? "?force=1" : ""}`);
      const data = await response.json().catch(() => ({}));
      let entry;
      if (response.ok) {
        entry = { quotas: parseQuotaData(provider, data), plan: data.plan || null, message: data.message || null, raw: data };
      } else if (response.status === 404) {
        return; // deleted while the request was in flight
      } else if (response.status === 401) {
        entry = { quotas: [], message: data.error || response.statusText };
      } else {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      setQuotaData((prev) => ({ ...prev, [connectionId]: entry }));
      setErrors((prev) => ({ ...prev, [connectionId]: null }));
      setQuotaCache(connectionId, entry);
    } catch (error) {
      setErrors((prev) => ({ ...prev, [connectionId]: error.message || "Failed to fetch quota" }));
    } finally {
      setLoading((prev) => ({ ...prev, [connectionId]: false }));
    }
  }, []);

  const loadQuotas = useCallback(
    async (list, shouldFetch = () => true) => {
      const targets = list.filter(shouldFetch);
      setLoading(buildLoadingState(targets));
      setErrors((prev) => filterQuotaStateByConnections(prev, list));
      setQuotaData((prev) => filterQuotaStateByConnections(prev, list));
      await Promise.all(targets.map((connection) => fetchQuota(connection.id, connection.provider)));
    },
    [fetchQuota],
  );

  const refreshAll = useCallback(
    async (manual = false) => {
      if (refreshingAll) return;
      setRefreshingAll(true);
      // Claude's usage endpoint rate-limits, so automatic rounds poll it every Nth time.
      const tick = (tickRef.current += 1);
      const claudeEvery = Math.round(CLAUDE_REFRESH_INTERVAL_MS / REFRESH_INTERVAL_MS);
      try {
        const list = await fetchConnections(page);
        if (list) await loadQuotas(list, (connection) => manual || connection.provider !== "claude" || tick % claudeEvery === 0);
      } finally {
        setRefreshingAll(false);
        setCycle(Date.now());
      }
    },
    [refreshingAll, fetchConnections, loadQuotas, page],
  );

  // First load, and again whenever a filter or the page changes.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setListLoading(true);
      setSettled(false);
      const list = await fetchConnections(page);
      if (cancelled) return;
      setListLoading(false);
      if (list) await loadQuotas(list);
      if (cancelled) return;
      setSettled(true);
      setCycle(Date.now());
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchConnections, loadQuotas, page]);

  useEffect(() => {
    queueMicrotask(() => {
      setAutoRefreshState(window.localStorage.getItem(AUTO_REFRESH_STORAGE_KEY) !== "false");
      setHydrated(true);
    });
    fetch("/api/settings", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : {}))
      .then((settings) => {
        setAutoPingConfigs({ claude: settings?.claudeAutoPing || {}, codex: settings?.codexAutoPing || {} });
        setQuotaVisibility(settings?.quotaVisibility || {});
      })
      .catch(() => {});
  }, []);

  const setAutoRefresh = useCallback((next) => {
    setAutoRefreshState(next);
    window.localStorage.setItem(AUTO_REFRESH_STORAGE_KEY, String(next));
  }, []);

  const refreshAllRef = useRef(refreshAll);
  useEffect(() => {
    refreshAllRef.current = refreshAll;
  });

  // One round a minute after the last one ended, paused while the tab is hidden.
  useEffect(() => {
    if (!hydrated || !autoRefresh || !cycle) return undefined;
    let timer = null;
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const start = () => {
      if (!timer) timer = setInterval(() => refreshAllRef.current(), REFRESH_INTERVAL_MS);
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [autoRefresh, hydrated, cycle]);

  const refreshOne = useCallback((connection) => fetchQuota(connection.id, connection.provider, { force: true }), [fetchQuota]);

  const spendReset = async (connection) => {
    if (busyId) return;
    setBusyId(connection.id);
    try {
      const response =
        connection.provider === "claude"
          ? await fetch(`/api/usage/${connection.id}/claude-reset`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ grantId: quotaData[connection.id]?.raw?.resetCredits?.nextGrantId }),
            })
          : await fetch(`/api/usage/${connection.id}/codex-reset-credits`, { method: "POST" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || result.code || "Failed to reset limit");
      await refreshOne(connection);
      notify.success("Limit reset");
    } catch (error) {
      notify.error(error.message || "Failed to reset limit");
    } finally {
      setBusyId(null);
    }
  };

  const setActive = async (connection, isActive) => {
    setBusyId(connection.id);
    try {
      const response = await putConnection(connection.id, { isActive });
      if (!response.ok) throw new Error();
      await fetchConnections(page);
    } catch {
      notify.error(isActive ? "The account could not be turned on" : "The account could not be turned off");
    } finally {
      setBusyId(null);
    }
  };

  const setManyActive = async (ids, isActive) => {
    if (!ids.length || bulkBusy) return;
    setBulkBusy(true);
    try {
      const responses = await Promise.all(ids.map((id) => putConnection(id, { isActive }).catch(() => null)));
      if (responses.some((response) => !response?.ok)) notify.error("Some accounts could not be changed");
      await fetchConnections(page);
    } finally {
      setBulkBusy(false);
    }
  };

  const remove = async (connection) => {
    const { id } = connection;
    setBusyId(id);
    try {
      const response = await fetch(`/api/providers/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setQuotaData((prev) => without(prev, id));
      setErrors((prev) => without(prev, id));
      try {
        window.localStorage.setItem(QUOTA_CACHE_KEY, JSON.stringify(without(getQuotaCache(), id)));
      } catch {
        // The cache is a convenience; a full or blocked store changes nothing here.
      }
      notify.success("Account deleted");
      await fetchConnections(page);
    } catch {
      notify.error("The account could not be deleted");
    } finally {
      setBusyId(null);
    }
  };

  /** Resolves to true once saved, so the dialog knows whether to close. */
  const update = async (connection, changes) => {
    try {
      const response = await putConnection(connection.id, changes);
      if (!response.ok) throw new Error();
    } catch {
      notify.error("The account could not be saved");
      return false;
    }
    await fetchConnections(page);
    if (USAGE_SUPPORTED_PROVIDERS.includes(connection.provider)) fetchQuota(connection.id, connection.provider);
    return true;
  };

  const saveAutoPing = async (connection, { reactive, schedule }) => {
    const { id, provider } = connection;
    const settingsKey = AUTO_PING_SETTINGS_KEYS[provider];
    if (!settingsKey) return;
    const previous = autoPingConfigs;
    const current = previous[provider] || {};
    const next = {
      ...current,
      connections: { ...(current.connections || {}), [id]: reactive },
      schedules: { ...(current.schedules || {}), [id]: schedule },
    };
    setAutoPingConfigs({ ...previous, [provider]: next });
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      const settings = response.ok ? await response.json() : {};
      const saved = await patchSettings({
        [settingsKey]: { ...(settings[settingsKey] || {}), connections: next.connections, schedules: next.schedules },
      });
      if (!saved.ok) throw new Error();
    } catch {
      setAutoPingConfigs(previous);
      notify.error("Auto-ping could not be saved");
    }
  };

  const setLimitShown = async (provider, quota, shown) => {
    const key = getQuotaVisibilityKey(quota);
    if (!provider || !key) return;
    const previous = quotaVisibility;
    const hidden = new Set(previous[provider]?.hidden || []);
    if (shown) hidden.delete(key);
    else hidden.add(key);
    // A family row replaces its members, so per-model leftovers must not linger.
    if (provider === "antigravity" && (key === "gemini" || key === "claude")) {
      for (const item of hidden) {
        if (item.startsWith(`${key}-`) && !(key === "gemini" && item.includes("image"))) hidden.delete(item);
      }
    }
    const next = { ...previous, [provider]: { ...previous[provider], hidden: [...hidden] } };
    setQuotaVisibility(next);
    try {
      const response = await patchSettings({ quotaVisibility: next });
      if (!response.ok) throw new Error();
    } catch {
      setQuotaVisibility(previous);
      notify.error("The shown limits could not be saved");
    }
  };

  return {
    connections,
    providerOptions,
    totals,
    pagination,
    pageSize,
    setPage,
    setPageSize: (size) => {
      setPage(1);
      setPageSizeState(size);
    },
    listLoading,
    listError,
    quotaData,
    loading,
    errors,
    settled,
    refreshAll,
    refreshingAll,
    refreshOne,
    autoRefresh,
    setAutoRefresh,
    cycle,
    busyId,
    bulkBusy,
    setActive,
    setManyActive,
    remove,
    update,
    spendReset,
    autoPingConfigs,
    saveAutoPing,
    quotaVisibility,
    setLimitShown,
  };
}
