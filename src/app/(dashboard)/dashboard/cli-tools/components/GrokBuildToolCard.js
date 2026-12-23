"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useModelCaps } from "@/shared/hooks/useModelCaps";
import { rememberEndpoint } from "./cliEndpointPresets";
import { matchKnownEndpoint } from "./cliEndpointMatch";
import { ModelSelectModal } from "@/shared/components";
import ConnectionFields from "./ConnectionFields";
import ToolLayout, { ModelField, previewKey } from "./ToolLayout";

const ENDPOINT = "/api/cli-tools/grok-build-settings";
const MODEL_SLOT = "9router";
const SUBAGENT_TYPES = [
  { id: "general-purpose", label: "General-purpose", help: "Implementation, testing, and full-capability delegated tasks" },
  { id: "explore", label: "Explore", help: "Read-only codebase research and investigation" },
  { id: "plan", label: "Plan", help: "Architecture and implementation planning" },
];

export default function GrokBuildToolCard({
  tool,
  hasActiveProviders,
  apiKeys,
  activeProviders,
  cloudEnabled,
}) {
  const { getCaps } = useModelCaps();
  const getContextWindow = (model) => getCaps(model)?.contextWindow || null;
  const [grokStatus, setGrokStatus] = useState(null);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState(apiKeys?.[0]?.key || "");
  const [selectedModel, setSelectedModel] = useState("");
  const [subagentModels, setSubagentModels] = useState({});
  const [modelTarget, setModelTarget] = useState(null); // "main" or subagent type
  const [modelAliases, setModelAliases] = useState({});
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const hasFetchedStatus = useRef(false);

  const configuredModel = grokStatus?.settings?.model;
  const currentBaseUrl = configuredModel?.base_url || "";
  const configStatus = !grokStatus?.installed
    ? null
    : !configuredModel?.base_url
      ? "not_configured"
      : matchKnownEndpoint(configuredModel.base_url)
        ? "configured"
        : "other";

  const hydrateForm = useCallback((status) => {
    const mainModel = status?.settings?.model?.model || "";
    const configuredSubagents = Object.fromEntries(
      SUBAGENT_TYPES
        .map((type) => [type.id, status?.settings?.subagentModels?.[type.id]?.model])
        .filter(([, model]) => Boolean(model)),
    );
    setSelectedModel(mainModel);
    setSubagentModels(configuredSubagents);
  }, []);

  const fetchModelAliases = useCallback(async () => {
    try {
      const res = await fetch("/api/models/alias");
      const data = await res.json();
      if (res.ok) setModelAliases(data.aliases || {});
    } catch (error) {
      console.error("Error fetching model aliases:", error);
    }
  }, []);

  const checkStatus = useCallback(async ({ hydrate = false } = {}) => {
    setChecking(true);
    try {
      const res = await fetch(ENDPOINT);
      const status = await res.json();
      setGrokStatus(status);
      hasFetchedStatus.current = true;
      if (hydrate) hydrateForm(status);
    } catch (error) {
      setGrokStatus({ installed: false, error: error.message });
    } finally {
      setChecking(false);
    }
  }, [hydrateForm]);

  useEffect(() => {
    let cancelled = false;
    const synchronize = async () => {
      if (!hasFetchedStatus.current) await checkStatus({ hydrate: true });
      if (!cancelled) await fetchModelAliases();
    };
    synchronize();
    return () => { cancelled = true; };
  }, [checkStatus, fetchModelAliases]);

  const getEffectiveBaseUrl = () => {
    const url = customBaseUrl || (typeof window !== "undefined"
      ? window.location.origin.replace("://localhost", "://127.0.0.1")
      : "http://127.0.0.1:20128");
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const handleApply = async () => {
    setApplying(true);
    setMessage(null);
    try {
      const keyToUse = selectedApiKey?.trim()
        || (apiKeys?.length > 0 ? apiKeys[0].key : null)
        || (!cloudEnabled ? "sk_9router" : null);
      const mappedSubagents = {};
      for (const type of SUBAGENT_TYPES) {
        const model = subagentModels[type.id]?.trim();
        if (model) mappedSubagents[type.id] = { model, contextWindow: getContextWindow(model) };
      }

      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: getEffectiveBaseUrl(),
          apiKey: keyToUse,
          model: selectedModel,
          contextWindow: getContextWindow(selectedModel),
          subagentModels: mappedSubagents,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        // Remember the endpoint so it stays selectable next time
        rememberEndpoint(getEffectiveBaseUrl());
        setMessage({ type: "success", text: "Main and subagent models applied" });
        checkStatus();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to apply settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setApplying(false);
    }
  };

  const handleReset = async () => {
    setRestoring(true);
    setMessage(null);
    try {
      const res = await fetch(ENDPOINT, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "Settings reset" });
        setSelectedModel("");
        setSubagentModels({});
        checkStatus();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to reset settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setRestoring(false);
    }
  };

  const handleModelSelect = (model) => {
    if (modelTarget === "main") {
      setSelectedModel(model.value);
    } else if (modelTarget) {
      setSubagentModels((current) => ({ ...current, [modelTarget]: model.value }));
    }
    setModelTarget(null);
  };

  const getManualConfigs = () => {
    const keyToUse = selectedApiKey?.trim()
      || (!cloudEnabled ? "sk_9router" : "<API_KEY_FROM_DASHBOARD>");
    const baseUrl = getEffectiveBaseUrl();
    const mainModel = selectedModel || "provider/model-id";
    const blocks = [
      `[models]\ndefault = "${MODEL_SLOT}"`,
      `[model.${MODEL_SLOT}]\nmodel = "${mainModel}"\nbase_url = "${baseUrl}"\nname = "Router2k"\ndescription = "Routed via Router2k gateway"\napi_backend = "chat_completions"\napi_key = "${keyToUse}"\ncontext_window = ${getContextWindow(mainModel) || 200000}`,
    ];
    const mappings = [];
    for (const type of SUBAGENT_TYPES) {
      const model = subagentModels[type.id]?.trim();
      if (!model) continue;
      const slot = `${MODEL_SLOT}-${type.id}`;
      mappings.push(`${type.id} = "${slot}"`);
      blocks.push(`[model.${slot}]\nmodel = "${model}"\nbase_url = "${baseUrl}"\nname = "Router2k ${type.id}"\ndescription = "Routed via Router2k gateway"\napi_backend = "chat_completions"\napi_key = "${keyToUse}"\ncontext_window = ${getContextWindow(model) || 200000}`);
    }
    if (mappings.length) blocks.splice(1, 0, `[subagents.models]\n${mappings.join("\n")}`);
    return [{ filename: "~/.grok/config.toml", content: `${blocks.join("\n\n")}\n` }];
  };

  return (
    <>
      <ToolLayout
        tool={tool}
        ready={Boolean(grokStatus)}
        checking={checking}
        installed={grokStatus?.installed}
        state={configStatus}
        currentUrl={currentBaseUrl}
        currentExtra={[
          configuredModel?.model,
          configuredModel?.context_window ? `${(configuredModel.context_window / 1000).toLocaleString()}K context` : "",
        ].filter(Boolean).join(" · ")}
        statusError={grokStatus?.error}
        install={{ command: "curl -fsSL https://x.ai/cli/install.sh | bash" }}
        notes={tool.notes}
        message={message}
        onApply={handleApply}
        applying={applying}
        applyDisabled={!selectedModel}
        applyHint="Choose a model before applying."
        onReset={handleReset}
        resetting={restoring}
        resetDisabled={!grokStatus?.has9Router}
        configs={getManualConfigs()}
        secret={previewKey(selectedApiKey, cloudEnabled)}
      >
        <ConnectionFields
          url={{ value: customBaseUrl || getEffectiveBaseUrl(), onChange: setCustomBaseUrl, requiresExternalUrl: tool.requiresExternalUrl }}
          apiKey={selectedApiKey}
          onApiKeyChange={setSelectedApiKey}
          apiKeys={apiKeys}
        />
        <ModelField
          label="Main model"
          value={selectedModel}
          onChange={setSelectedModel}
          onPick={() => setModelTarget("main")}
          canPick={hasActiveProviders}
        />
        {SUBAGENT_TYPES.map((type) => (
          <ModelField
            key={type.id}
            label={`${type.label} subagent`}
            hint={type.help}
            value={subagentModels[type.id] || ""}
            onChange={(value) => setSubagentModels((current) => ({ ...current, [type.id]: value }))}
            onPick={() => setModelTarget(type.id)}
            canPick={hasActiveProviders}
            placeholder={selectedModel ? `${selectedModel} (inherited)` : "Same as the main model"}
          />
        ))}
      </ToolLayout>

      {modelTarget ? (
        <ModelSelectModal
          isOpen={Boolean(modelTarget)}
          onClose={() => setModelTarget(null)}
          onSelect={handleModelSelect}
          selectedModel={modelTarget === "main" ? selectedModel : subagentModels[modelTarget] || ""}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title={modelTarget === "main" ? "Choose the main model" : "Choose a subagent model"}
        />
      ) : null}
    </>
  );
}
