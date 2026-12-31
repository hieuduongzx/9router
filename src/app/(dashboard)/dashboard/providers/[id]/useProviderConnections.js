import { useCallback, useEffect, useRef, useState } from "react";
import { isAnthropicCompatibleProvider, isOpenAICompatibleProvider } from "@/shared/constants/providers";
import { useNotificationStore } from "@/store/notificationStore";
import { saveSwap, swapped } from "../connectionOrder";
import { AUTO_PING_SETTINGS_KEYS } from "../providerInfo";
import { requestJson } from "../request";

const EMPTY_SETTINGS = {
  strategy: {},
  globalStrategy: "fill-first",
  globalStickyLimit: 3,
  thinkingMode: "auto",
  autoPing: { enabled: false, connections: {}, schedules: {} },
};

function readSettings(settings, providerId) {
  const autoPingKey = AUTO_PING_SETTINGS_KEYS[providerId];
  const autoPing = (autoPingKey && settings[autoPingKey]) || {};
  return {
    strategy: settings.providerStrategies?.[providerId] || {},
    globalStrategy: settings.fallbackStrategy || "fill-first",
    globalStickyLimit: settings.stickyRoundRobinLimit || 3,
    thinkingMode: settings.providerThinking?.[providerId]?.mode || "auto",
    autoPing: {
      ...autoPing,
      enabled: autoPing.enabled === true,
      connections: autoPing.connections || {},
      schedules: autoPing.schedules || {},
    },
  };
}

async function findNode(providerId, retry) {
  // A custom endpoint created a moment ago can be missing on one worker for a beat.
  for (let attempt = 0; ; attempt += 1) {
    const data = await requestJson("/api/provider-nodes");
    const node = (data.nodes || []).find((entry) => entry.id === providerId) || null;
    if (node || !retry || attempt >= 3) return node;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

/** One provider's connections, proxies, custom endpoint and per-provider settings. */
export default function useProviderConnections(providerId) {
  const notify = useNotificationStore();
  const [connections, setConnections] = useState([]);
  const [proxyPools, setProxyPools] = useState([]);
  const [node, setNode] = useState(null);
  const [settings, setSettings] = useState(EMPTY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const loadId = useRef(0);

  const reload = useCallback(async () => {
    const id = ++loadId.current;
    const isCompatible = isOpenAICompatibleProvider(providerId) || isAnthropicCompatibleProvider(providerId);
    try {
      const [connectionData, foundNode, proxyData, settingsData] = await Promise.all([
        requestJson("/api/providers", {}, "Could not load connections"),
        findNode(providerId, isCompatible),
        requestJson("/api/proxy-pools?isActive=true").catch(() => ({})),
        requestJson("/api/settings").catch(() => null),
      ]);
      if (id !== loadId.current) return;
      setConnections((connectionData.connections || []).filter((entry) => entry.provider === providerId));
      setNode(foundNode);
      setProxyPools(proxyData.proxyPools || []);
      if (settingsData) setSettings(readSettings(settingsData, providerId));
      setLoadError("");
    } catch (error) {
      if (id === loadId.current) setLoadError(error.message);
    } finally {
      if (id === loadId.current) setLoading(false);
    }
  }, [providerId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    return () => { loadId.current += 1; };
  }, [reload]);

  const patchLocal = (id, patch) =>
    setConnections((previous) => previous.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));

  const setActive = async (id, isActive) => {
    patchLocal(id, { isActive });
    try {
      await requestJson(`/api/providers/${id}`, { method: "PUT", body: { isActive } }, "Could not update the connection");
    } catch (error) {
      patchLocal(id, { isActive: !isActive });
      notify.error(error.message);
    }
  };

  const setManyActive = async (ids, isActive) => {
    const results = await Promise.allSettled(ids.map((id) => requestJson(`/api/providers/${id}`, { method: "PUT", body: { isActive } })));
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed > 0) notify.error(`${failed} of ${ids.length} connections could not be updated`);
    else notify.success(`${isActive ? "Turned on" : "Turned off"} ${ids.length === 1 ? "1 connection" : `${ids.length} connections`}`);
    await reload();
  };

  /** Rejects on failure so a dialog can stay open and show why. */
  const update = async (id, changes) => {
    await requestJson(`/api/providers/${id}`, { method: "PUT", body: changes }, "Could not save the connection");
    await reload();
  };

  const create = async (data) => {
    await requestJson("/api/providers", { method: "POST", body: { provider: providerId, ...data } }, "Could not save the connection");
    await reload();
  };

  const remove = async (ids) => {
    const errors = [];
    for (const id of ids) {
      try {
        await requestJson(`/api/providers/${id}`, { method: "DELETE" }, "Could not delete the connection");
      } catch (error) {
        errors.push(error.message);
      }
    }
    if (errors.length === 0) notify.success(ids.length === 1 ? "Connection deleted" : `${ids.length} connections deleted`);
    else notify.error(ids.length === 1 ? errors[0] : `${errors.length} of ${ids.length} connections could not be deleted`);
    await reload();
  };

  const move = async (from, to) => {
    const before = connections;
    setConnections(swapped(before, from, to));
    try {
      await saveSwap(before, from, to);
    } catch (error) {
      notify.error(error.message);
    }
    await reload();
  };

  /** `assignments`: [{ connectionId, proxyPoolId | null }] */
  const assignProxies = async (assignments) => {
    let failed = 0;
    for (const { connectionId, proxyPoolId } of assignments) {
      try {
        await requestJson(`/api/providers/${connectionId}`, { method: "PUT", body: { proxyPoolId } });
      } catch {
        failed += 1;
      }
    }
    if (failed > 0) notify.warning(`${failed} of ${assignments.length} connections could not be updated`);
    else notify.success(assignments.length === 1 ? "Proxy updated" : `Proxy updated for ${assignments.length} connections`);
    await reload();
  };

  const clearCooldown = async (models) => {
    try {
      for (const model of models) {
        await requestJson(
          "/api/models/availability",
          { method: "POST", body: { action: "clearCooldown", provider: providerId, model } },
          "Could not clear the cooldown",
        );
      }
      notify.success("Cooldown cleared");
    } catch (error) {
      notify.error(error.message);
    }
    await reload();
  };

  // Settings are one shared document, so each save re-reads it and changes only this provider.
  const saveProviderMap = async (key, change) => {
    try {
      const current = (await requestJson("/api/settings"))[key] || {};
      const next = { ...current };
      const value = change(current[providerId] || {});
      if (value && Object.keys(value).length > 0) next[providerId] = value;
      else delete next[providerId];
      await requestJson("/api/settings", { method: "PATCH", body: { [key]: next } }, "Could not save the setting");
    } catch (error) {
      notify.error(error.message || "Could not save the setting");
      await reload();
    }
  };

  /** Merges into the saved override; a key set to `undefined` goes back to the global default. */
  const saveStrategy = (patch) => {
    const merge = (strategy) =>
      Object.fromEntries(Object.entries({ ...strategy, ...patch }).filter(([, value]) => value !== undefined));
    setSettings((previous) => ({ ...previous, strategy: merge(previous.strategy) }));
    return saveProviderMap("providerStrategies", merge);
  };

  const saveThinkingMode = (mode) => {
    setSettings((previous) => ({ ...previous, thinkingMode: mode }));
    return saveProviderMap("providerThinking", () => (mode === "auto" ? null : { mode }));
  };

  const saveAutoPing = async (connectionId, { reactive, schedule }) => {
    const key = AUTO_PING_SETTINGS_KEYS[providerId];
    if (!key) return;
    try {
      const saved = (await requestJson("/api/settings"))[key] || {};
      const next = {
        ...saved,
        connections: { ...saved.connections, [connectionId]: reactive },
        schedules: { ...saved.schedules, [connectionId]: schedule },
      };
      await requestJson("/api/settings", { method: "PATCH", body: { [key]: next } }, "Could not save auto-ping");
      notify.success("Auto-ping saved");
    } catch (error) {
      notify.error(error.message);
    }
    await reload();
  };

  const updateNode = async (data) => {
    const result = await requestJson(`/api/provider-nodes/${providerId}`, { method: "PUT", body: data }, "Could not save the endpoint");
    if (result.node) setNode(result.node);
    await reload();
  };

  const deleteNode = () =>
    requestJson(`/api/provider-nodes/${providerId}`, { method: "DELETE" }, "Could not delete the provider");

  return {
    providerId,
    connections,
    proxyPools,
    node,
    settings,
    loading,
    loadError,
    reload,
    setActive,
    setManyActive,
    update,
    create,
    remove,
    move,
    assignProxies,
    clearCooldown,
    saveStrategy,
    saveThinkingMode,
    saveAutoPing,
    updateNode,
    deleteNode,
  };
}
