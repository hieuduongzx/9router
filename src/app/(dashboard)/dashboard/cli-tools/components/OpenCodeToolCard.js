"use client";

import { useState, useEffect, useRef } from "react";
import { rememberEndpoint } from "./cliEndpointPresets";
import { matchKnownEndpoint } from "./cliEndpointMatch";
import { Check } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { ModelSelectModal } from "@/shared/components";
import ConnectionFields from "./ConnectionFields";
import ToolLayout, { AddButton, Field, ModelField, ModelList, previewKey } from "./ToolLayout";

export default function OpenCodeToolCard({ tool, baseUrl, apiKeys, activeProviders, cloudEnabled }) {
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState("");
  const [subagentModel, setSubagentModel] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [subagentModalOpen, setSubagentModalOpen] = useState(false);
  const [modelAliases, setModelAliases] = useState({});
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [selectedModels, setSelectedModels] = useState([]);
  const [activeModel, setActiveModel] = useState("");
  const selectedModelsRef = useRef([]);

  useEffect(() => {
    selectedModelsRef.current = selectedModels;
  }, [selectedModels]);

  useEffect(() => {
    if (apiKeys?.length > 0 && !selectedApiKey) {
      setSelectedApiKey(apiKeys[0].key);
    }
  }, [apiKeys, selectedApiKey]);

  useEffect(() => {
    checkStatus();
    fetchModelAliases();
  }, []);

  // Sync models from existing config
  useEffect(() => {
    if (status?.opencode?.models) {
      setSelectedModels(status.opencode.models);
    }
    if (status?.opencode?.activeModel) {
      setActiveModel(status.opencode.activeModel);
    }

    // Parse subagent settings from agent.explorer if exists
    if (status?.config?.agent?.explorer?.model?.startsWith("9router/")) {
      setSubagentModel(status.config.agent.explorer.model.replace("9router/", ""));
    }
  }, [status]);

  const fetchModelAliases = async () => {
    try {
      const res = await fetch("/api/models/alias");
      const data = await res.json();
      if (res.ok) setModelAliases(data.aliases || {});
    } catch (error) {
      console.error("Error fetching model aliases:", error);
    }
  };

  const saveModels = async (models) => {
    try {
      const keyToUse = (selectedApiKey && selectedApiKey.trim())
        ? selectedApiKey
        : (!cloudEnabled ? "sk_9router" : selectedApiKey);
      const validActiveModel = models.includes(activeModel) ? activeModel : (models[0] || "");
      const res = await fetch("/api/cli-tools/opencode-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: getEffectiveBaseUrl(),
          apiKey: keyToUse,
          models,
          activeModel: validActiveModel,
          subagentModel,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Failed to save the model list");
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    }
  };

  const currentBaseUrl = status?.config?.provider?.["9router"]?.options?.baseURL || "";

  const getConfigStatus = () => {
    if (!status?.installed) return null;
    if (!status.config) return "not_configured";
    if (!status.has9Router) return "not_configured";
    const url = status.config?.provider?.["9router"]?.options?.baseURL || "";
    return matchKnownEndpoint(url) ? "configured" : "other";
  };

  const configStatus = getConfigStatus();

  const getEffectiveBaseUrl = () => {
    const url = customBaseUrl || baseUrl;
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const getDisplayUrl = () => customBaseUrl || `${baseUrl}/v1`;

  const checkStatus = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/cli-tools/opencode-settings");
      const data = await res.json();
      setStatus(data);
    } catch (error) {
      setStatus({ installed: false, error: error.message });
    } finally {
      setChecking(false);
    }
  };

  const handleApply = async () => {
    setApplying(true);
    setMessage(null);
    try {
      const keyToUse = (selectedApiKey && selectedApiKey.trim())
        ? selectedApiKey
        : (!cloudEnabled ? "sk_9router" : selectedApiKey);

      const res = await fetch("/api/cli-tools/opencode-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: getEffectiveBaseUrl(),
          apiKey: keyToUse,
          models: selectedModels,
          activeModel: activeModel === "" ? "" : (activeModel || selectedModels[0]),
          subagentModel: subagentModel
        }),
      });
      const data = await res.json();
      if (res.ok) {
        // Remember the endpoint so it stays selectable next time
        rememberEndpoint(getEffectiveBaseUrl());
        setMessage({ type: "success", text: "Settings applied" });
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
      const res = await fetch("/api/cli-tools/opencode-settings", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "Settings reset" });
        setSubagentModel("");
        setSelectedModels([]);
        setActiveModel("");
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

  const editConfig = async (url, init, onDone) => {
    // Not installed here: the list only feeds the config preview.
    if (!status?.installed) {
      onDone();
      return;
    }
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Failed to update the config");
      onDone();
      checkStatus();
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    }
  };

  const toggleActiveModel = (model) => {
    if (model !== activeModel) {
      setActiveModel(model);
      return;
    }
    editConfig("/api/cli-tools/opencode-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clearActiveModel: true }),
    }, () => setActiveModel(""));
  };

  const removeModel = (model) => editConfig(
    `/api/cli-tools/opencode-settings?model=${encodeURIComponent(model)}`,
    { method: "DELETE" },
    () => {
      setSelectedModels((current) => current.filter((item) => item !== model));
      if (activeModel === model) setActiveModel("");
    },
  );

  const getManualConfigs = () => {
    const keyToUse = (selectedApiKey && selectedApiKey.trim())
      ? selectedApiKey
      : (!cloudEnabled ? "sk_9router" : "<API_KEY_FROM_DASHBOARD>");

    const modelsToShow = selectedModels.length > 0 ? selectedModels : ["provider/model-id"];
    const activeModelToShow = activeModel || selectedModels[0] || modelsToShow[0];
    const effectiveSubagentModel = subagentModel || activeModelToShow;

    const modelsObj = {};
    modelsToShow.forEach(m => {
      modelsObj[m] = { name: m, modalities: { input: ["text", "image"], output: ["text"] } };
    });

    return [{
      filename: "~/.config/opencode/opencode.json",
      content: JSON.stringify({
        provider: {
          "9router": {
            npm: "@ai-sdk/openai-compatible",
            options: { baseURL: getEffectiveBaseUrl(), apiKey: keyToUse },
            models: modelsObj,
          },
        },
        model: `9router/${activeModelToShow}`,
        agent: {
          explorer: {
            description: "Fast explorer subagent for codebase exploration",
            mode: "subagent",
            model: `9router/${effectiveSubagentModel}`
          }
        }
      }, null, 2),
    }];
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
        install={{ command: "npm install -g opencode-ai", verify: "opencode" }}
        notes={tool.notes}
        message={message}
        onApply={handleApply}
        applying={applying}
        applyDisabled={selectedModels.length === 0}
        applyHint="Add a model before applying."
        onReset={handleReset}
        resetting={restoring}
        resetDisabled={!status?.has9Router}
        configs={getManualConfigs()}
        secret={previewKey(selectedApiKey, cloudEnabled)}
      >
        <ConnectionFields
          url={{ value: customBaseUrl || getDisplayUrl(), onChange: setCustomBaseUrl, requiresExternalUrl: tool.requiresExternalUrl }}
          apiKey={selectedApiKey}
          onApiKeyChange={setSelectedApiKey}
          apiKeys={apiKeys}
        />
        <Field label="Models" hint="Changes to this list are saved right away when OpenCode is installed here.">
          <div className="grid gap-2">
            <ModelList
              models={selectedModels}
              onRemove={removeModel}
              empty="No models yet. Add at least one."
              renderExtra={(model) => (
                <Button
                  type="button"
                  variant={model === activeModel ? "secondary" : "ghost"}
                  size="sm"
                  className="mb-1 -ml-1.5"
                  aria-pressed={model === activeModel}
                  onClick={() => toggleActiveModel(model)}
                >
                  {model === activeModel ? <Check aria-hidden /> : null}
                  <span>{model === activeModel ? "Default model" : "Make default"}</span>
                </Button>
              )}
            />
            <AddButton className="w-fit" onClick={() => setModalOpen(true)} disabled={!activeProviders?.length}>Add models</AddButton>
          </div>
        </Field>
        <ModelField
          label="Subagent model"
          hint="Used by the explorer subagent. Leave empty to use the default model."
          value={subagentModel}
          onChange={setSubagentModel}
          onPick={() => setSubagentModalOpen(true)}
          canPick={Boolean(activeProviders?.length)}
          placeholder={activeModel || "provider/model-id"}
        />
      </ToolLayout>

      {modalOpen ? (
        <ModelSelectModal
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false);
            // Without the CLI here there is no config of ours to keep in step.
            if (status?.installed) saveModels(selectedModelsRef.current);
          }}
          onSelect={(model) => {
            if (!selectedModels.includes(model.value)) {
              setSelectedModels([...selectedModels, model.value]);
              if (!activeModel) setActiveModel(model.value);
            }
          }}
          onDeselect={(model) => {
            const remaining = selectedModels.filter((m) => m !== model.value);
            setSelectedModels(remaining);
            if (activeModel === model.value) setActiveModel(remaining[0] || "");
          }}
          selectedModel={null}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          addedModelValues={selectedModels}
          closeOnSelect={false}
          title="Add models for OpenCode"
        />
      ) : null}

      {subagentModalOpen ? (
        <ModelSelectModal
          isOpen={subagentModalOpen}
          onClose={() => setSubagentModalOpen(false)}
          onSelect={(model) => { setSubagentModel(model.value); setSubagentModalOpen(false); }}
          selectedModel={subagentModel}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title="Choose a subagent model"
        />
      ) : null}
    </>
  );
}
