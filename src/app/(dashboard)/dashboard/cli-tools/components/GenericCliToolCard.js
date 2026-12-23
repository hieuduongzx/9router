"use client";


import { useState, useEffect } from "react";
import { rememberEndpoint } from "./cliEndpointPresets";
import { buildModelGroups, collectModelValues, LIVE_CATALOG_PROVIDERS } from "@/shared/utils/selectableModels";
import {
  PI_CONTEXT_WINDOWS,
  PI_MAX_TOKENS,
  PI_THINKING_LEVELS,
  PI_DEFAULT_THINKING_LEVELS,
  PI_DEFAULT_CAPS,
  PI_CAP_LIMITS,
  formatTokens,
  sanitizeCap,
  capOptions,
  piModelCaps,
  capsFromModelInfo,
  buildPiModelEntry,
  readPiModels,
  piInputHasImage,
} from "@/shared/utils/piModels";
import { Loader2 } from "lucide-react";
import { ModelSelectModal, Select } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import ConnectionFields from "./ConnectionFields";
import ToolLayout, { AddButton, Field, ModelField, ModelList } from "./ToolLayout";

export default function GenericCliToolCard({
  tool,
  baseUrl,
  apiKeys,
  activeProviders = [],
  cloudEnabled,
}) {
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState(() => apiKeys?.[0]?.key || "");
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedModels, setSelectedModels] = useState([]);
  const [modelCaps, setModelCaps] = useState({});
  const [modelInfo, setModelInfo] = useState({});
  const [addingAll, setAddingAll] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [customBaseUrl, setCustomBaseUrl] = useState("");

  const endpointUrl = `/api/cli-tools/${tool.id}-settings`;

  useEffect(() => {
    let active = true;
    fetch(endpointUrl)
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          setStatus(data);
          const cfg = data?.config;
          if (tool.id === "pi") {
            const pi = readPiModels(cfg);
            if (pi) {
              setSelectedModels(pi.ids);
              setModelCaps(pi.caps);
            }
          } else {
            const mod = cfg?.model || cfg?.openai?.model || cfg?.providers?.["9router"]?.models?.[0]?.id;
            if (mod) setSelectedModel((prev) => prev || mod);
          }
        }
      })
      .catch((error) => {
        if (active) setStatus({ installed: false, error: error.message });
      });
    return () => {
      active = false;
    };
  }, [endpointUrl, tool.id]);

  // Model capability metadata from the picker's own endpoint, keyed by the routed
  // model value this card stores. Adding a model then starts from the catalog's
  // vision / reasoning / context values instead of hardcoded defaults.
  useEffect(() => {
    if (tool.id !== "pi") return;
    let active = true;
    fetch("/api/models", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const info = {};
        for (const model of data?.models || []) {
          const key = model.routedModel || model.fullModel;
          if (key) info[key] = { ...(model.caps || {}), thinking_levels: model.thinking_levels };
        }
        setModelInfo(info);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tool.id]);

  const checkStatus = async () => {
    setChecking(true);
    try {
      const res = await fetch(endpointUrl);
      const data = await res.json();
      setStatus(data);
      const cfg = data?.config;
      if (tool.id === "pi") {
        const pi = readPiModels(cfg);
        if (pi) {
          setSelectedModels(pi.ids);
          setModelCaps(pi.caps);
        }
      } else {
        const mod = cfg?.model || cfg?.openai?.model || cfg?.providers?.["9router"]?.models?.[0]?.id;
        if (mod && !selectedModel) setSelectedModel(mod);
      }
    } catch (error) {
      setStatus({ installed: false, error: error.message });
    } finally {
      setChecking(false);
    }
  };

  const getEffectiveBaseUrl = () => {
    const url = customBaseUrl || `${baseUrl}/v1`;
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const getCurrentBaseUrl = () => {
    if (!status?.config) return "";
    const cfg = status.config;
    if (typeof cfg.baseUrl === "string") return cfg.baseUrl;
    if (typeof cfg.openai?.base_url === "string") return cfg.openai.base_url;
    if (typeof cfg.providers?.["9router"]?.base_url === "string") return cfg.providers["9router"].base_url;
    if (typeof cfg.providers?.["9router"]?.baseUrl === "string") return cfg.providers["9router"].baseUrl;
    return "";
  };

  const currentBaseUrl = getCurrentBaseUrl();

  const getConfigStatus = () => {
    if (!status?.installed) return null;
    if (!status.has9Router) return "not_configured";
    return "configured";
  };

  const configStatus = getConfigStatus();

  const handleApply = async () => {
    setApplying(true);
    setMessage(null);
    try {
      const keyToUse = (selectedApiKey && selectedApiKey.trim())
        ? selectedApiKey
        : (!cloudEnabled ? "sk_9router" : selectedApiKey);

      const payload = {
        baseUrl: getEffectiveBaseUrl(),
        apiKey: keyToUse,
      };

      if (tool.id === "pi") {
        payload.models = (selectedModels.length > 0 ? selectedModels : ["provider/model-id"]).map((id) =>
          buildPiModelEntry(id, modelCaps[id])
        );
      } else {
        payload.model = selectedModel;
      }

      const res = await fetch(endpointUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        rememberEndpoint(getEffectiveBaseUrl());
        setMessage({ type: "success", text: data.message || "Settings applied" });
        await checkStatus();
      } else {
        setMessage({ type: "error", text: data.error?.message || data.error || "Failed to apply settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setApplying(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    setMessage(null);
    try {
      const res = await fetch(endpointUrl, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: data.message || "Settings removed" });
        await checkStatus();
      } else {
        setMessage({ type: "error", text: data.error?.message || data.error || "Failed to reset settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setRestoring(false);
    }
  };

  const handleSelectModel = (model) => {
    if (tool.id === "pi") {
      if (!selectedModels.includes(model.value)) {
        setSelectedModels((prev) => [...prev, model.value]);
        // /api/models knows nothing about live-catalog-only models (commandcode,
        // cursor…), so the picker hands over the caps its rows carry.
        const info = { ...model.caps, ...modelInfo[model.value] };
        setModelCaps((prev) => ({ ...prev, [model.value]: prev[model.value] || capsFromModelInfo(info) }));
      }
    } else {
      setSelectedModel(model.value);
    }
    setModalOpen(false);
  };

  // Resolve every model a user can currently route to, using the same rules as the
  // model picker (shared builder). Walking the static registry alone missed
  // anything the picker knows from other sources: no-auth free providers never own
  // a connection row (OpenCode Free), models registered through /api/models/custom
  // live outside PROVIDER_MODELS, user aliases and live per-account catalogs are
  // runtime data, and disabled models must not be re-added.
  const loadActiveModelValues = async () => {
    const readJson = async (url) => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    };

    const [providersData, aliasData, customData, disabledData] = await Promise.all([
      readJson("/api/providers"),
      readJson("/api/models/alias"),
      readJson("/api/models/custom"),
      readJson("/api/models/disabled"),
    ]);

    const allConnections = providersData?.connections ?? activeProviders ?? [];
    const connections = allConnections.filter((conn) => conn && conn.isActive !== false);

    // Live per-account catalogs (cursor/cline/clinepass/zed) are not in the registry.
    const liveModels = {};
    await Promise.all(
      LIVE_CATALOG_PROVIDERS.map(async (providerId) => {
        const connectionIds = connections.filter((conn) => conn.provider === providerId).map((conn) => conn.id);
        if (connectionIds.length === 0) return;
        const lists = await Promise.all(connectionIds.map((id) => readJson(`/api/providers/${id}/models`)));
        liveModels[providerId] = lists.flatMap((data) => (Array.isArray(data?.models) ? data.models : []));
      })
    );

    const groups = buildModelGroups({
      connections,
      allConnections,
      modelAliases: aliasData?.aliases || {},
      customModels: customData?.models || [],
      disabledModels: disabledData?.disabled || {},
      liveModels,
    });

    // Seeds for every model being added: the picker's own row when it carries
    // capability fields (live catalogs), otherwise the /api/models entry. Doing it
    // here keeps "Add All" and "Add Model" from disagreeing about the same model.
    const caps = {};
    for (const group of Object.values(groups)) {
      for (const model of group.models) {
        if (!model?.value) continue;
        if (!model.caps && !modelInfo[model.value]) continue;
        caps[model.value] = capsFromModelInfo({ ...model.caps, ...modelInfo[model.value] });
      }
    }

    return { values: collectModelValues(groups), caps };
  };

  const handleAddAllActiveModels = async () => {
    setAddingAll(true);
    setMessage(null);
    try {
      const { values: allModels, caps } = await loadActiveModelValues();
      if (allModels.length === 0) {
        setMessage({ type: "error", text: "No active models to add. Connect a provider first." });
        return;
      }
      setSelectedModels((prev) => Array.from(new Set([...prev, ...allModels])));
      setModelCaps((prev) => {
        const next = { ...prev };
        allModels.forEach((id) => { next[id] ||= caps[id] || capsFromModelInfo(modelInfo[id]); });
        return next;
      });
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setAddingAll(false);
    }
  };

  const handleRemoveModel = (modelToRemove) => {
    setSelectedModels((prev) => prev.filter((m) => m !== modelToRemove));
    setModelCaps((prev) => {
      const next = { ...prev };
      delete next[modelToRemove];
      return next;
    });
  };

  const setModelCap = (modelId, key, value) => {
    setModelCaps((prev) => ({
      ...prev,
      [modelId]: {
        ...PI_DEFAULT_CAPS,
        ...prev[modelId],
        [key]: sanitizeCap(value, PI_DEFAULT_CAPS[key], PI_CAP_LIMITS[key]),
      },
    }));
  };

  const setModelInput = (modelId, mode) => {
    setModelCaps((prev) => ({
      ...prev,
      [modelId]: { ...piModelCaps(prev[modelId]), input: mode === "text+image" ? ["text", "image"] : ["text"] },
    }));
  };

  const setModelReasoning = (modelId, enabled) => {
    setModelCaps((prev) => ({ ...prev, [modelId]: { ...piModelCaps(prev[modelId]), reasoning: enabled } }));
  };

  // Keep at least one supported level: a model with every level nulled leaves Pi no
  // thinking state it can select.
  const toggleThinkingLevel = (modelId, level) => {
    setModelCaps((prev) => {
      const caps = piModelCaps(prev[modelId]);
      const supported = caps.thinkingLevels ?? PI_DEFAULT_THINKING_LEVELS;
      const enabled = supported.includes(level);
      const next = enabled ? supported.filter((l) => l !== level) : [...supported, level];
      if (next.length === 0) return prev;
      return { ...prev, [modelId]: { ...caps, thinkingLevels: PI_THINKING_LEVELS.filter((l) => next.includes(l)) } };
    });
  };

  const getInstallCommand = () => {
    switch (tool.id) {
      case "pi":
        return "curl -fsSL https://pi.dev/install.sh | sh  # or: npm install -g --ignore-scripts @earendil-works/pi-coding-agent";
      case "omp":
        return "npm install -g oh-my-pi";
      case "crush":
        return "brew install charmbracelet/tap/crush  # or go install github.com/charmbracelet/crush@latest";
      case "forge":
        return "cargo install forgecode";
      case "smelt":
        return "cargo install smelt";
      case "codewhale":
        return "cargo install codewhale";
      default:
        return `npm install -g ${tool.id}`;
    }
  };

  const getManualConfigContent = () => {
    const effectiveUrl = getEffectiveBaseUrl();
    const key = selectedApiKey || "sk_9router";
    const mod = selectedModel || "provider/model-id";

    switch (tool.id) {
      case "pi": {
        const modelsList = selectedModels.length > 0 ? selectedModels : [mod];
        return [
          {
            filename: "~/.pi/agent/models.json",
            content: JSON.stringify(
              {
                providers: {
                  "9router": {
                    baseUrl: effectiveUrl,
                    apiKey: key,
                    api: "openai-completions",
                    models: modelsList.map((id) => buildPiModelEntry(id, modelCaps[id])),
                  },
                },
              },
              null,
              2
            ),
          },
        ];
      }
      case "omp":
        return [
          {
            filename: "~/.omp/agent/models.yml",
            content: `providers:\n  9router:\n    baseUrl: ${effectiveUrl}\n    apiKey: ${key}\n    api: openai-completions\n    authHeader: true\n    disableStrictTools: true\n    discovery:\n      type: proxy`,
          },
        ];
      case "crush":
        return [
          {
            filename: "~/.config/crush/crush.json",
            content: JSON.stringify(
              {
                providers: {
                  "9router": {
                    type: "openai-compat",
                    base_url: effectiveUrl,
                    api_key: key,
                    models: [{ id: mod, name: mod, context_window: 128000 }],
                  },
                },
              },
              null,
              2
            ),
          },
        ];
      case "forge":
        return [
          {
            filename: "~/.forge/config.toml",
            content: `# Forge config — managed by 9Router\n\n[openai]\napi_key = "${key}"\nbase_url = "${effectiveUrl}"\nmodel = "${mod}"`,
          },
        ];
      case "smelt":
        return [
          {
            filename: "~/.smelt/config.json",
            content: JSON.stringify({ baseUrl: effectiveUrl, apiKey: key, model: mod, _managedBy: "9router" }, null, 2),
          },
        ];
      case "codewhale":
        return [
          {
            filename: "~/.codewhale/config.toml",
            content: `# CodeWhale config — managed by 9Router\n\n[openai]\nbase_url = "${effectiveUrl}"\napi_key = "${key}"\nmodel = "${mod}"`,
          },
        ];
      default:
        return [];
    }
  };

  return (
    <>
      <ToolLayout
        tool={tool}
        ready={Boolean(status)}
        checking={checking}
        installed={status?.installed}
        state={configStatus}
        currentUrl={currentBaseUrl}
        statusError={status?.error}
        install={{ command: getInstallCommand() }}
        notes={tool.notes}
        message={message}
        onApply={handleApply}
        applying={applying}
        applyDisabled={checking || (tool.id === "pi" && selectedModels.length === 0)}
        applyHint="Add a model before applying."
        onReset={handleRestore}
        resetting={restoring}
        resetDisabled={!status?.has9Router || checking}
        configs={getManualConfigContent()}
        secret={selectedApiKey || "sk_9router"}
      >
        <ConnectionFields
          url={{ value: customBaseUrl || getEffectiveBaseUrl(), onChange: setCustomBaseUrl, requiresExternalUrl: tool.requiresExternalUrl, currentUrl: currentBaseUrl }}
          apiKey={selectedApiKey}
          onApiKeyChange={setSelectedApiKey}
          apiKeys={apiKeys}
        />
        {tool.id === "pi" ? (
          <Field label="Models" hint="Pi needs to know what each model can do. Values start from the model catalog.">
            <div className="grid gap-2">
              <ModelList
                models={selectedModels}
                onRemove={handleRemoveModel}
                empty="No models yet. Add the ones you want to use in Pi."
                renderExtra={(modelId) => {
                  const caps = piModelCaps(modelCaps[modelId]);
                  return (
                    <div className="mb-1.5 mr-1.5 mt-1 grid gap-2 sm:grid-cols-2">
                      <Select
                        aria-label="Context window"
                        value={caps.contextWindow}
                        onChange={(event) => setModelCap(modelId, "contextWindow", event.target.value)}
                        options={capOptions(PI_CONTEXT_WINDOWS, caps.contextWindow).map((n) => ({ value: n, label: `${formatTokens(n)} context` }))}
                      />
                      <Select
                        aria-label="Maximum output"
                        value={caps.maxTokens}
                        onChange={(event) => setModelCap(modelId, "maxTokens", event.target.value)}
                        options={capOptions(PI_MAX_TOKENS, caps.maxTokens).map((n) => ({ value: n, label: `${formatTokens(n)} output` }))}
                      />
                      <Select
                        aria-label="Input"
                        value={piInputHasImage(caps) ? "text+image" : "text"}
                        onChange={(event) => setModelInput(modelId, event.target.value)}
                        options={[{ value: "text", label: "Text only" }, { value: "text+image", label: "Text and images" }]}
                      />
                      <Select
                        aria-label="Thinking"
                        value={caps.reasoning ? "on" : "off"}
                        onChange={(event) => setModelReasoning(modelId, event.target.value === "on")}
                        options={[{ value: "off", label: "No thinking" }, { value: "on", label: "Thinking" }]}
                      />
                      {caps.reasoning ? (
                        <fieldset className="sm:col-span-2">
                          <legend className="mb-1 text-[13px] text-muted-foreground">Thinking levels it supports</legend>
                          <div className="flex flex-wrap gap-1">
                            {PI_THINKING_LEVELS.map((level) => {
                              const enabled = (caps.thinkingLevels ?? PI_DEFAULT_THINKING_LEVELS).includes(level);
                              return (
                                <Button
                                  key={level}
                                  type="button"
                                  size="sm"
                                  variant={enabled ? "secondary" : "ghost"}
                                  aria-pressed={enabled}
                                  onClick={() => toggleThinkingLevel(modelId, level)}
                                >
                                  {level}
                                </Button>
                              );
                            })}
                          </div>
                        </fieldset>
                      ) : null}
                    </div>
                  );
                }}
              />
              <div className="flex flex-wrap gap-2">
                <AddButton onClick={() => setModalOpen(true)} disabled={!activeProviders?.length}>Add model</AddButton>
                <Button type="button" variant="outline" size="sm" onClick={handleAddAllActiveModels} disabled={addingAll}>
                  {addingAll ? <Loader2 aria-hidden className="animate-spin" /> : null}
                  <span>Add every active model</span>
                </Button>
                {selectedModels.length ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedModels([])}>Clear all</Button>
                ) : null}
              </div>
            </div>
          </Field>
        ) : null}
        {tool.id !== "omp" && tool.id !== "pi" ? (
          <ModelField
            label="Model"
            value={selectedModel}
            onChange={setSelectedModel}
            onPick={() => setModalOpen(true)}
            canPick={Boolean(activeProviders?.length)}
          />
        ) : null}
      </ToolLayout>

      <ModelSelectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSelect={handleSelectModel}
        activeProviders={activeProviders}
      />
    </>
  );
}
