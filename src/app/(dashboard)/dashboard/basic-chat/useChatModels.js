"use client";

import { useEffect, useMemo, useState } from "react";

import { getModelsByProviderId } from "@/shared/constants/models";
import { isAnthropicCompatibleProvider, isOpenAICompatibleProvider } from "@/shared/constants/providers";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { imageModelId } from "@/shared/constants/imageModels";

function toProviderModel(raw, connection, isLive) {
  const id = typeof raw === "string" ? raw : raw?.id || raw?.name || raw?.model || "";
  if (!id || raw?.kind === "image" || imageModelId(id)) return null;
  const { provider } = connection;
  const isCompatible = isOpenAICompatibleProvider(provider) || isAnthropicCompatibleProvider(provider);
  // Live catalogs already carry routed ids, except for the generic compatible providers.
  const routed = !isLive || (isCompatible && !id.includes("/")) ? `${provider}/${id}` : id;
  return { id: routed, name: raw?.name || raw?.displayName || id };
}

async function loadProviderGroups() {
  const res = await fetch("/api/providers", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Providers did not load");
  const connections = (data.connections || []).filter((connection) => connection?.isActive !== false);

  const live = await Promise.all(connections.map(async (connection) => {
    try {
      const response = await fetch(`/api/providers/${connection.id}/models`, { cache: "no-store" });
      if (!response.ok) return [];
      const payload = await response.json();
      const list = payload?.models || payload?.data || payload?.results || payload;
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }));

  const groups = new Map();
  connections.forEach((connection, index) => {
    const group = groups.get(connection.provider) || { id: connection.provider, name: connection.name || connection.provider, models: new Map() };
    const models = [
      ...getModelsByProviderId(connection.provider).map((model) => toProviderModel(model, connection, false)),
      ...live[index].map((model) => toProviderModel(model, connection, true)),
    ];
    for (const model of models) {
      if (model && !group.models.has(model.id)) group.models.set(model.id, model);
    }
    groups.set(connection.provider, group);
  });
  return [...groups.values()].map((group) => ({ ...group, models: [...group.models.values()] })).filter((group) => group.models.length);
}

/**
 * Models this chat can call. Published models always work; the ones behind them
 * are listed for administrators only, while the gateway accepts unpublished models.
 */
export function useChatModels() {
  const published = usePublishedModels();
  const { status, account } = useAuthStatus();
  const isAdmin = account?.role === "admin";
  const [direct, setDirect] = useState({ groups: [], loading: true });

  useEffect(() => {
    if (status === "loading") return undefined;
    let active = true;
    (async () => {
      let groups = [];
      try {
        // The settings are readable by administrators only.
        const settings = isAdmin ? await fetch("/api/settings").then((res) => (res.ok ? res.json() : null)) : null;
        if (settings?.restrictToPublishedModels === false) groups = await loadProviderGroups();
      } catch {
        // Published models are enough to chat with.
      }
      if (active) setDirect({ groups, loading: false });
    })();
    return () => { active = false; };
  }, [status, isAdmin]);

  return useMemo(() => {
    const groups = new Map();
    const index = new Map();
    const add = (groupId, groupName, icon, model) => {
      if (index.has(model.id)) return;
      if (!groups.has(groupId)) groups.set(groupId, { id: groupId, name: groupName, icon, models: [] });
      const entry = { ...model, providerId: groupId, providerName: groupName };
      groups.get(groupId).models.push(entry);
      index.set(model.id, entry);
    };
    for (const model of published.models) {
      add(model.provider, model.provider, model.providerIcon, { id: model.id, name: model.id, pricing: model.pricing, capabilities: model.capabilities });
    }
    for (const group of direct.groups) {
      for (const model of group.models) add(group.id, group.name, group.id, model);
    }
    return {
      groups: [...groups.values()],
      index,
      loading: published.loading || (index.size === 0 && direct.loading),
      error: published.error,
    };
  }, [published, direct]);
}
