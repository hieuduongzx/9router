import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getThinkingLevels } from "open-sse/providers/thinkingLevels.js";
import { getModelKind, getModelsByProviderId } from "@/shared/constants/models";
import { applyQoderModelNames, getProviderCustomModelRows } from "@/shared/utils/providerCustomModels";
import { fetchSuggestedModels } from "@/shared/utils/providerModelsFetcher";
import { mergeCatalogModels, supportsLiveCatalog } from "@/shared/utils/selectableModels";
import { useNotificationStore } from "@/store/notificationStore";
import { requestJson } from "../request";
import { exportToRoute } from "./exportToRoute";

const isQoder = (providerId) => providerId === "qoder" || providerId === "qoder-cn";
const CATALOG_PREFIXED = new Set(["nous", "qoder", "qoder-cn"]);
const isLlm = (model) => {
  const kind = getModelKind(model);
  return !kind || kind === "llm";
};

const withId = (set, id) => new Set(set).add(id);
const withoutId = (set, id) => {
  const next = new Set(set);
  next.delete(id);
  return next;
};

/** Everything about one provider's chat models: catalogue, custom, disabled, tests, export. */
export default function useProviderModels({ providerId, traits, connections, loading, thinkingMode }) {
  const { storageAlias, displayAlias, isCompatible, isNoAuth, info } = traits;
  const notify = useNotificationStore();
  const [aliases, setAliases] = useState({});
  const [customModels, setCustomModels] = useState([]);
  const [disabledIds, setDisabledIds] = useState([]);
  const [liveModels, setLiveModels] = useState([]);
  const [kiloModels, setKiloModels] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [syncedAt, setSyncedAt] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState(null);
  const [testResults, setTestResults] = useState({});
  const [testError, setTestError] = useState("");
  const [testingIds, setTestingIds] = useState(() => new Set());
  const [testingAll, setTestingAll] = useState(false);
  const [exportingIds, setExportingIds] = useState(() => new Set());
  const catalogRequest = useRef(0);

  const catalogConnection = connections.find(supportsLiveCatalog);
  const catalogId = catalogConnection?.id;
  const catalogUpdatedAt = catalogConnection?.updatedAt;
  const activeConnection = connections.find((connection) => connection.isActive !== false);
  const modelsFetcher = info?.modelsFetcher;

  const loadAliases = useCallback(async () => {
    try {
      setAliases((await requestJson("/api/models/alias")).aliases || {});
    } catch { /* legacy aliases only add rows; the list works without them */ }
  }, []);

  const loadCustom = useCallback(async () => {
    try {
      setCustomModels((await requestJson("/api/models/custom", {}, "Could not load custom models")).models || []);
    } catch (error) {
      notify.error(error.message);
    }
  }, [notify]);

  const disabledUrl = `/api/models/disabled?providerAlias=${encodeURIComponent(storageAlias)}`;
  const loadDisabled = useCallback(async () => {
    try {
      setDisabledIds((await requestJson(disabledUrl, {}, "Could not load disabled models")).ids || []);
    } catch (error) {
      notify.error(error.message);
    }
  }, [disabledUrl, notify]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAliases();
    loadCustom();
    loadDisabled();
  }, [loadAliases, loadCustom, loadDisabled]);

  // GET reads the saved catalogue, POST asks the provider again and saves the answer.
  const loadCatalog = useCallback(async (force = false) => {
    const requestId = ++catalogRequest.current;
    const isCurrent = () => requestId === catalogRequest.current;
    setSyncing(Boolean(catalogId));
    setCatalogError("");
    if (!force) {
      setLiveModels([]);
      setSyncedAt(null);
    }
    if (!catalogId) return;
    try {
      const data = await requestJson(
        `/api/providers/${encodeURIComponent(catalogId)}/models`,
        { method: force ? "POST" : "GET" },
        "Could not load the model list",
      );
      if (!isCurrent()) return;
      if (data.provider !== providerId) throw new Error("Could not load the model list");
      if (data.warning) setCatalogError(data.warning);
      if (data.syncedAt) setSyncedAt(data.syncedAt);
      if (!data.models?.length) return;
      const prefix = CATALOG_PREFIXED.has(providerId) ? `${providerId}/` : null;
      setLiveModels(mergeCatalogModels(
        providerId,
        data.models.map((model) =>
          prefix && model.id.startsWith(prefix) ? { ...model, id: model.id.slice(prefix.length) } : model),
      ));
    } catch (error) {
      if (isCurrent()) setCatalogError(error.message);
    } finally {
      if (isCurrent()) setSyncing(false);
    }
  }, [catalogId, providerId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCatalog();
    return () => { catalogRequest.current += 1; };
  }, [loadCatalog, catalogUpdatedAt]);

  useEffect(() => {
    if (providerId !== "kilocode" || loading || catalogId) return undefined;
    let cancelled = false;
    requestJson("/api/providers/kilo/free-models")
      .then((data) => { if (!cancelled && data.models?.length) setKiloModels(data.models); })
      .catch((error) => console.warn("Could not load free models:", error.message));
    return () => { cancelled = true; };
  }, [providerId, loading, catalogId]);

  useEffect(() => {
    if (loading || !modelsFetcher || catalogId) return undefined;
    let cancelled = false;
    fetchSuggestedModels(modelsFetcher).then((models) => { if (!cancelled) setSuggested(models || []); });
    return () => { cancelled = true; };
  }, [modelsFetcher, loading, catalogId]);

  const builtIn = useMemo(() => {
    if (isCompatible) return [];
    const base = catalogId && liveModels.length > 0 ? liveModels : getModelsByProviderId(providerId);
    const known = new Set(base.map((model) => model.id));
    const extra = catalogId ? [] : kiloModels.filter((model) => !known.has(model.id));
    return applyQoderModelNames([...base, ...extra], customModels, storageAlias);
  }, [isCompatible, catalogId, liveModels, providerId, kiloModels, customModels, storageAlias]);

  const customRows = useMemo(() => getProviderCustomModelRows({
    customModels,
    modelAliases: aliases,
    providerAlias: storageAlias,
    builtInModels: builtIn,
    type: "llm",
  }), [customModels, aliases, storageAlias, builtIn]);

  const disabledSet = new Set(disabledIds);
  const chatModels = builtIn.filter(isLlm);
  const enabledModels = chatModels.filter((model) => !disabledSet.has(model.id));
  const disabledModels = chatModels.filter((model) => disabledSet.has(model.id));

  const allThinkingLevels = new Set();
  for (const { id } of [...chatModels, ...customRows]) {
    for (const level of getThinkingLevels(providerId, id) || []) {
      if (level !== "none") allThinkingLevels.add(level);
    }
  }
  const thinkingSuffix = (modelId) =>
    thinkingMode !== "auto" && getThinkingLevels(providerId, modelId)?.includes(thinkingMode) ? `(${thinkingMode})` : "";

  const toRow = (model, extra) => ({
    key: `${extra.source}-${model.id}`,
    id: model.id,
    name: model.name && model.name !== model.id ? model.name : "",
    callName: `${displayAlias}/${model.id}${thinkingSuffix(model.id)}`,
    isFree: Boolean(model.isFree),
    alias: model.alias,
    ...extra,
  });
  const rows = [
    ...customRows.map((model) => toRow(model, { source: model.source })),
    ...enabledModels.map((model) => toRow(model, { source: "builtIn" })),
  ];

  const added = new Set([...Object.values(aliases), ...customRows.map((model) => model.fullModel)]);
  const builtInIds = new Set(builtIn.map((model) => model.id));
  const suggestions = catalogId
    ? []
    : suggested.filter((model) => !added.has(`${storageAlias}/${model.id}`) && !builtInIds.has(model.id));

  const canTest = Boolean(activeConnection) || isNoAuth;

  const announceCustomChange = async () => {
    await loadCustom();
    window.dispatchEvent(new CustomEvent("customModelChanged"));
  };

  const saveCustom = (id, { type = "llm", ...rest } = {}) =>
    requestJson(
      "/api/models/custom",
      { method: "POST", body: { providerAlias: storageAlias, id, type, ...rest } },
      `Could not add ${id}`,
    );

  /** Resolves true when saved, so a form knows whether to close. */
  const addCustom = async (id, { type = "llm", caps, transport } = {}) => {
    if (type === "llm" && [...builtIn, ...customRows].some((model) => model.id === id)) {
      notify.warning(`${id} is already in the list`);
      return false;
    }
    try {
      await saveCustom(id, { type, ...(caps ? { caps } : {}), ...(transport ? { transport } : {}) });
      await announceCustomChange();
      notify.success(`Added ${id}`);
      return true;
    } catch (error) {
      notify.error(error.message);
      return false;
    }
  };

  const removeCustom = async (targets) => {
    let removed = 0;
    let firstError = "";
    for (const row of targets) {
      const url = row.source === "custom"
        ? `/api/models/custom?${new URLSearchParams({ providerAlias: storageAlias, id: row.id, type: "llm" })}`
        : `/api/models/alias?alias=${encodeURIComponent(row.alias)}`;
      try {
        await requestJson(url, { method: "DELETE" }, "Could not remove the model");
        removed += 1;
      } catch (error) {
        firstError ||= error.message;
      }
    }
    if (firstError) notify.error(firstError);
    if (removed > 1) notify.success(`Removed ${removed} models`);
    if (targets.some((row) => row.source === "custom")) await announceCustomChange();
    if (targets.some((row) => row.source !== "custom")) await loadAliases();
  };

  const changeDisabled = async (request) => {
    try {
      await request();
      await loadDisabled();
    } catch (error) {
      notify.error(error.message);
    }
  };
  const disable = (ids) => changeDisabled(
    () => requestJson("/api/models/disabled", { method: "POST", body: { providerAlias: storageAlias, ids } }, "Could not disable the model"),
  );
  const enable = (id) => changeDisabled(
    () => requestJson(`${disabledUrl}&id=${encodeURIComponent(id)}`, { method: "DELETE" }, "Could not enable the model"),
  );
  const enableAll = () => changeDisabled(
    () => requestJson(disabledUrl, { method: "DELETE" }, "Could not enable the models"),
  );

  /** Reads the provider's own list and saves what isn't here yet as custom models. */
  const importModels = async () => {
    if (importing) return;
    if (!activeConnection) {
      setImportStatus({ failed: true, text: "Turn on a connection before importing models." });
      return;
    }
    setImporting(true);
    setImportStatus(null);
    try {
      const data = await requestJson(`/api/providers/${activeConnection.id}/models`, {}, "Could not read the provider's model list");
      const prefixes = [storageAlias, displayAlias, ...(isQoder(providerId) ? ["qoder", "qoder-cn"] : [])];
      const existing = new Set([...builtIn, ...customRows].map((model) => model.id));
      const incoming = new Map();
      for (const model of data.models || []) {
        if (!isLlm(model)) continue;
        let id = String(model.id || model.name || model.model || "").trim();
        for (const prefix of prefixes) {
          if (prefix && id.startsWith(`${prefix}/`)) id = id.slice(prefix.length + 1);
        }
        if (providerId === "gemini" && id.startsWith("models/")) id = id.slice("models/".length);
        // Qoder ids are opaque, so known ones are saved again to pick up their display names.
        if (id && (isQoder(providerId) || !existing.has(id))) incoming.set(id, model.name);
      }

      let saved = 0;
      let firstError = "";
      for (const [id, name] of incoming) {
        try {
          await saveCustom(id, isQoder(providerId) ? { name: name || id } : {});
          saved += 1;
        } catch (error) {
          firstError ||= error.message;
        }
      }
      if (saved > 0) await announceCustomChange();

      const total = data.models?.length || 0;
      const outcome = saved > 0
        ? `The provider lists ${total} models; ${saved} ${isQoder(providerId) ? "saved" : "added"}.`
        : `The provider lists ${total} models; none were new.`;
      setImportStatus({ failed: Boolean(firstError), text: [outcome, firstError, data.warning].filter(Boolean).join(" ") });
    } catch (error) {
      setImportStatus({ failed: true, text: error.message });
    } finally {
      setImporting(false);
    }
  };

  const probe = async (id) => {
    try {
      const response = await fetch("/api/models/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: `${storageAlias}/${id}` }),
      });
      const data = await response.json().catch(() => ({}));
      const ok = response.ok && data.ok === true;
      return { id, ok, error: ok ? "" : data.error || `HTTP ${response.status}` };
    } catch (error) {
      return { id, ok: false, error: error.message || "Network error" };
    }
  };
  const recordResults = (results) =>
    setTestResults((previous) => ({ ...previous, ...Object.fromEntries(results.map(({ id, ok }) => [id, ok ? "ok" : "error"])) }));

  const testModel = async (id) => {
    if (testingIds.has(id)) return;
    setTestingIds((previous) => withId(previous, id));
    const result = await probe(id);
    recordResults([result]);
    setTestError(result.ok ? "" : `${id}: ${result.error}`);
    setTestingIds((previous) => withoutId(previous, id));
  };

  const testMany = async (ids) => {
    const [first, ...rest] = [...new Set(ids)];
    if (!first || !canTest || testingAll || testingIds.size > 0) return;
    setTestingAll(true);
    setTestError("");
    setTestingIds(new Set([first, ...rest]));
    // One request goes ahead alone so an expired token is refreshed once, not by every request.
    const results = [await probe(first), ...(await Promise.all(rest.map(probe)))];
    recordResults(results);
    const failed = results.filter((result) => !result.ok);
    if (failed.length === 0) notify.success(`All ${results.length} models answered`);
    else setTestError(`${failed.length} of ${results.length} models failed. ${failed[0].id}: ${failed[0].error}`);
    setTestingIds(new Set());
    setTestingAll(false);
  };

  const exportModel = async (id) => {
    if (exportingIds.has(id)) return;
    setExportingIds((previous) => withId(previous, id));
    try {
      const { result, name } = await exportToRoute({
        providerId,
        providerName: info?.name || providerId,
        routeModel: `${storageAlias}/${id}`,
        modelId: id,
      });
      if (result === "exists") notify.info(`The route ${name} already uses this model`);
      else notify.success(result === "created" ? `Created the route ${name}` : `Added this model to the route ${name}`);
    } catch (error) {
      notify.error(error.message);
    } finally {
      setExportingIds((previous) => withoutId(previous, id));
    }
  };

  return {
    rows,
    enabledIds: enabledModels.map((model) => model.id),
    disabledModels,
    suggestions,
    thinkingLevels: [...allThinkingLevels],
    hasCatalog: Boolean(catalogId),
    syncing,
    syncedAt,
    catalogError,
    refreshCatalog: () => loadCatalog(true),
    canTest,
    testResults,
    testError,
    testingIds,
    testingAll,
    testModel,
    testMany,
    exportingIds,
    exportModel,
    canImport: Boolean(activeConnection),
    importing,
    importStatus,
    importModels,
    addCustom,
    removeCustom,
    disable,
    enable,
    enableAll,
  };
}
