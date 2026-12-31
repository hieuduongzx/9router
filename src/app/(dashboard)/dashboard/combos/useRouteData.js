"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { comboPricingTarget } from "@/lib/publishedModelsCatalog";
import { thinkingModeMeta } from "@/shared/utils/comboModelConfig";
import { updateComboStrategies } from "@/shared/utils/comboStrategies";
import { notify } from "@/store/notificationStore";
import { effectiveStrategy, isPublishable } from "./routeOptions";

const JSON_HEADERS = { "Content-Type": "application/json" };

async function request(url, options, fallbackMessage) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || fallbackMessage);
    error.status = response.status;
    throw error;
  }
  return body;
}

const send = (method, url, body, message) =>
  request(url, { method, headers: JSON_HEADERS, body: JSON.stringify(body) }, message);

const setPublished = async (routeId, published) => {
  if (!published) {
    await request(`/api/models/published?comboId=${encodeURIComponent(routeId)}`, { method: "DELETE" }, "The route could not be unpublished");
    return;
  }
  try {
    await send("POST", "/api/models/published", { comboId: routeId }, "The route could not be published");
  } catch (error) {
    // 409 means it is already published, which is what was asked for.
    if (error.status !== 409) throw error;
  }
};

/**
 * Prices are keyed by brand plus public name, so renaming a route or changing
 * its brand moves the key. The old entry is dropped first; otherwise the old
 * name would keep billing at the old rate.
 */
export async function writeRoutePricing(route, change) {
  if (!change) return;
  const target = comboPricingTarget(route);
  const removeAt = (key) =>
    request(`/api/pricing?${new URLSearchParams({ provider: key.provider, model: key.model })}`, { method: "DELETE" }, "The default rate could not be restored");

  if (change.previousTarget) {
    await removeAt(change.previousTarget).catch((error) => {
      if (change.mode === "reset") throw error;
    });
  }
  if (change.mode === "reset") {
    if (target) await removeAt(target);
    return;
  }
  if (target) {
    await send("PATCH", "/api/pricing", { [target.provider]: { [target.model]: change.pricing } }, "The rate could not be saved");
  }
}

export function useRouteData() {
  const [routes, setRoutes] = useState([]);
  const [publishedIds, setPublishedIds] = useState(() => new Set());
  const [connections, setConnections] = useState([]);
  const [brands, setBrands] = useState([]);
  const [settings, setSettings] = useState({});
  const [canEditPricing, setCanEditPricing] = useState(false);
  // Requests per route name over the last 24 hours; null until they are in.
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [combos, providers, settingsBody, brandsBody, published] = await Promise.all([
        request("/api/combos", {}, "Routes could not be loaded"),
        request("/api/providers", {}, "Providers could not be loaded"),
        request("/api/settings", {}, "Settings could not be loaded"),
        request("/api/models/providers", {}, "Brands could not be loaded"),
        request("/api/models/published", {}, "Published routes could not be loaded"),
      ]);
      // Web search and fetch combos are managed under Media providers.
      setRoutes((combos.combos || []).filter((combo) => !combo.kind || combo.kind === "llm"));
      setCanEditPricing(combos.canEditPricing === true);
      setConnections(providers.connections || []);
      setSettings(settingsBody);
      setBrands(brandsBody.providers || []);
      setPublishedIds(new Set((published.models || []).map((model) => model.comboId)));
      setError("");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  // Only the shorter windows count by the name a client called; from 7 days on the ranking
  // groups by the model behind it, which would credit one route with another one's traffic.
  useEffect(() => {
    let cancelled = false;
    request("/api/ranking/models?period=24h&limit=100", {}, "Usage could not be loaded")
      .then(({ models }) => {
        if (!cancelled) setUsage(new Map((models || []).map((entry) => [entry.model, entry])));
      })
      .catch(() => {}); // the routes work without figures
    return () => {
      cancelled = true;
    };
  }, []);

  const strategies = useMemo(() => settings.comboStrategies || {}, [settings]);
  const defaultStrategy = settings.comboStrategy || "fallback";

  const updateStrategies = useCallback(async (change) => {
    const next = await updateComboStrategies(change);
    setSettings((state) => ({ ...state, comboStrategy: next.defaultStrategy, comboStrategies: next.strategies }));
  }, []);

  const patchStrategy = useCallback(
    async (names, patch) => {
      try {
        await updateStrategies((all) => {
          for (const name of [names].flat()) {
            all[name] = { fallbackStrategy: effectiveStrategy(all[name], defaultStrategy), ...all[name], ...patch };
          }
        });
        return true;
      } catch (reason) {
        notify.error(reason.message);
        return false;
      }
    },
    [updateStrategies, defaultStrategy],
  );

  const togglePublished = async (targets, published) => {
    const list = [targets].flat().filter((route) => publishedIds.has(route.id) !== published && (!published || isPublishable(route)));
    if (list.length === 0) {
      notify.info(published ? "These routes are already published, or are missing a brand or members." : "These routes are not published.");
      return;
    }
    const results = await Promise.allSettled(list.map((route) => setPublished(route.id, published)));
    setPublishedIds((current) => {
      const next = new Set(current);
      results.forEach((result, index) => {
        if (result.status !== "fulfilled") return;
        if (published) next.add(list[index].id);
        else next.delete(list[index].id);
      });
      return next;
    });
    const failures = results.filter((result) => result.status === "rejected");
    const done = list.length - failures.length;
    if (failures.length > 0) notify.error(failures[0].reason.message);
    if (done > 0) {
      const what = list.length === 1 ? list[0].name : `${done} routes`;
      notify.success(`${published ? "Published" : "Unpublished"} ${what}`);
    }
  };

  const deleteRoutes = async (ids) => {
    const results = await Promise.allSettled(
      ids.map((id) => request(`/api/combos/${id}`, { method: "DELETE" }, "The route could not be deleted")),
    );
    const removed = new Set(ids.filter((_, index) => results[index].status === "fulfilled"));
    setRoutes((current) => current.filter((route) => !removed.has(route.id)));
    const failed = ids.length - removed.size;
    if (removed.size > 0) notify.success(removed.size === 1 ? "Route deleted" : `${removed.size} routes deleted`);
    if (failed > 0) notify.error(failed === 1 ? "1 route could not be deleted" : `${failed} routes could not be deleted`);
    return removed;
  };

  /**
   * Creates or updates a route, then writes what is stored elsewhere: rate,
   * strategy, publishing. `strategy` undefined leaves the saved one alone (it
   * follows a rename); null clears it, so the route uses the default.
   */
  const saveRoute = async (route, { data, pricing, strategy, published }) => {
    const saved = route
      ? await send("PUT", `/api/combos/${route.id}`, data, "The route could not be saved")
      : await send("POST", "/api/combos", data, "The route could not be created");

    const problems = [];
    const attempt = async (work) => {
      try {
        await work();
      } catch (reason) {
        problems.push(reason.message);
      }
    };
    await attempt(() => writeRoutePricing(saved, pricing));
    const renamed = Boolean(route) && route.name !== saved.name;
    if (strategy !== undefined || renamed) {
      await attempt(() =>
        updateStrategies((all) => {
          const kept = strategy === undefined ? all[route.name] : strategy;
          if (renamed) delete all[route.name];
          if (kept) all[saved.name] = kept;
          else delete all[saved.name];
        }),
      );
    }
    const wasPublished = route ? publishedIds.has(route.id) : false;
    if (published !== wasPublished && (!published || isPublishable(saved))) {
      await attempt(() => setPublished(saved.id, published));
    }
    await refresh();
    // The route itself is stored by now, so a later failure is reported without reopening the form.
    if (problems.length > 0) notify.error(problems.join(". "), `${saved.name} was saved, with a problem`);
    else notify.success(route ? `Saved ${saved.name}` : `Created ${saved.name}`);
    return saved;
  };

  const setThinking = async (route, thinkingMode) => {
    const previous = route.thinkingMode || "auto";
    if (previous === thinkingMode) return;
    const apply = (value) =>
      setRoutes((current) => current.map((item) => (item.id === route.id ? { ...item, thinkingMode: value } : item)));
    apply(thinkingMode);
    try {
      await send(
        "PUT",
        `/api/combos/${route.id}`,
        {
          name: route.name,
          models: route.models,
          modelProvider: route.modelProvider,
          thinkingMode,
          capabilityOverrides: route.capabilityOverrides || {},
          disabledMembers: route.disabledMembers || [],
        },
        "Thinking could not be changed",
      );
      notify.success(`Thinking set to ${thinkingModeMeta(thinkingMode).label} for ${route.name}`);
    } catch (reason) {
      apply(previous);
      notify.error(reason.message);
    }
  };

  const savePricing = async (route, change) => {
    if (!route.pricingTarget) throw new Error("Choose a brand for this route before setting its rate.");
    await writeRoutePricing(route, change);
    await refresh();
    notify.success(`Rate saved for ${route.name}`);
  };

  /** Never throws: a failed call comes back as a failed test. */
  const testRoute = async (route, { strategy, ...body }) => {
    try {
      // The probe has no smart mode. It walks the members in order instead, which
      // is what a smart route does when its router gives no answer.
      return await send("POST", `/api/combos/${route.id}/test`, { ...body, strategy: strategy === "smart" ? "fallback" : strategy }, "The route could not be tested");
    } catch (reason) {
      return { ok: false, results: [], error: reason.message };
    }
  };

  const saveCapacityAdapter = async (capacityAdapter) => {
    const previous = settings.capacityAdapter;
    setSettings((state) => ({ ...state, capacityAdapter }));
    try {
      await send("PATCH", "/api/settings", { capacityAdapter }, "The input fallback could not be saved");
    } catch (reason) {
      setSettings((state) => ({ ...state, capacityAdapter: previous }));
      notify.error(reason.message);
    }
  };

  return {
    routes,
    publishedIds,
    connections,
    brands,
    settings,
    strategies,
    defaultStrategy,
    canEditPricing,
    usage,
    loading,
    error,
    refresh,
    patchStrategy,
    togglePublished,
    deleteRoutes,
    saveRoute,
    setThinking,
    savePricing,
    testRoute,
    saveCapacityAdapter,
  };
}
