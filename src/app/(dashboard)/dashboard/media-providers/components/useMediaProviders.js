"use client";

import { useCallback, useEffect, useState } from "react";

import { AI_PROVIDERS } from "@/shared/constants/providers";
import { memberHealth } from "@/shared/utils/memberHealth";
import { routerSyncNotice, syncRouterMembers } from "@/shared/utils/syncRouterMembers";
import { notify } from "@/store/notificationStore";

async function load(url, message) {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || message);
  return body;
}

/** Provider accounts and media combos behind the listing pages, plus the on/off switch. */
export function useMediaProviders({ withCustomNodes = false, withCombos = false } = {}) {
  const [connections, setConnections] = useState([]);
  const [customNodes, setCustomNodes] = useState([]);
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [togglingId, setTogglingId] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [providers, nodes, comboList] = await Promise.all([
        load("/api/providers", "Providers could not be loaded"),
        withCustomNodes ? load("/api/provider-nodes", "Custom providers could not be loaded") : {},
        withCombos ? load("/api/combos", "Combos could not be loaded") : {},
      ]);
      setConnections(providers.connections || []);
      setCustomNodes((nodes.nodes || []).filter((node) => node.type === "custom-embedding"));
      setCombos(comboList.combos || []);
      setError("");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }, [withCustomNodes, withCombos]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  /** Turns every account of a provider on or off, and its members in model routes with it. */
  const toggleProvider = async (provider, enabled) => {
    const accounts = connections.filter((item) => item.provider === provider.id);
    const setActive = (ids, isActive) =>
      setConnections((current) => current.map((item) => (ids.has(item.id) ? { ...item, isActive } : item)));
    setTogglingId(provider.id);
    setActive(new Set(accounts.map((item) => item.id)), enabled);

    const results = await Promise.allSettled(
      accounts.map(async (account) => {
        const response = await fetch(`/api/providers/${account.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: enabled }),
        });
        if (!response.ok) throw new Error();
      }),
    );
    const failed = accounts.filter((_, index) => results[index].status === "rejected");
    for (const account of failed) setActive(new Set([account.id]), account.isActive !== false);
    if (failed.length > 0) notify.error(`${provider.name} could not be turned ${enabled ? "on" : "off"} for every account`);

    if (failed.length < accounts.length) {
      try {
        const { updated } = await syncRouterMembers(provider.id, enabled);
        notify.success(routerSyncNotice(enabled, updated) || `${provider.name} is ${enabled ? "on" : "off"}`);
      } catch (reason) {
        notify.error(reason.message);
      }
    }
    setTogglingId("");
  };

  return { connections, customNodes, combos, loading, error, refresh, toggleProvider, togglingId };
}

/** What a listing row needs to know about one provider. */
export function describeProvider(provider, connections) {
  const accounts = connections.filter((item) => item.provider === provider.id);
  const noAuth = Boolean(AI_PROVIDERS[provider.id]?.noAuth);
  return {
    provider,
    accounts: accounts.length,
    // Keyless providers answer without an account, so they belong with the connected ones.
    connected: accounts.length > 0 || noAuth,
    on: accounts.length === 0 || accounts.some((item) => item.isActive !== false),
    health: accounts.length > 0 || noAuth ? memberHealth(provider.id, { connections }) : null,
  };
}
