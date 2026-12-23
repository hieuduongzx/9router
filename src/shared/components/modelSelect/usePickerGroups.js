"use client";

import { useEffect, useMemo, useState } from "react";

import { AI_PROVIDERS } from "@/shared/constants/providers";
import { buildModelGroups } from "@/shared/utils/selectableModels";

const SOURCES = {
  providers: "/api/providers?include=models",
  combos: "/api/combos",
  nodes: "/api/provider-nodes",
  custom: "/api/models/custom",
  disabled: "/api/models/disabled",
};

async function load(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.json();
}

/**
 * Everything the picker can offer, grouped by provider. The grouping rules live
 * in `selectableModels`, shared with the CLI tool cards, so the two never list
 * different models. A source that fails is left out and reported in `failed`.
 */
export function usePickerGroups({ activeProviders, modelAliases, kindFilter }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const names = Object.keys(SOURCES);
    Promise.allSettled(names.map((name) => load(SOURCES[name]))).then((results) => {
      if (cancelled) return;
      const next = {};
      const missing = [];
      results.forEach((result, index) => {
        if (result.status === "fulfilled") next[names[index]] = result.value;
        else missing.push(names[index]);
      });
      setData(next);
      setFailed(missing);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(() => {
    if (!data) return {};
    const all = data.providers?.connections || activeProviders || [];
    const active = all.filter((connection) => {
      if (!connection || connection.isActive === false) return false;
      if (!kindFilter) return true;
      return (AI_PROVIDERS[connection.provider]?.serviceKinds || ["llm"]).includes(kindFilter);
    });
    return buildModelGroups({
      connections: active,
      allConnections: all,
      kindFilter,
      modelAliases,
      providerNodes: data.nodes?.nodes || [],
      customModels: data.custom?.models || [],
      disabledModels: data.disabled?.disabled || {},
      liveModels: data.providers?.liveModels || {},
    });
  }, [data, activeProviders, modelAliases, kindFilter]);

  return { groups, routes: data?.combos?.combos || [], loading: data === null, failed };
}
