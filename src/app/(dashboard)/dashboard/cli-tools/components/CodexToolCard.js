"use client";


import { useState, useEffect } from "react";
import { matchKnownEndpoint } from "./cliEndpointMatch";
import { rememberEndpoint } from "./cliEndpointPresets";
import { getCurrentCodexProviderSettings } from "./codexConfig";
import CodexProfiles from "./CodexProfiles";
import { ModelSelectModal } from "@/shared/components";
import ConnectionFields from "./ConnectionFields";
import ToolLayout, { ModelField, previewKey } from "./ToolLayout";

export default function CodexToolCard({ tool, baseUrl, apiKeys, activeProviders, cloudEnabled }) {
  const [codexStatus, setCodexStatus] = useState(null);
  const [checkingCodex, setCheckingCodex] = useState(false);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [subagentModel, setSubagentModel] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [subagentModalOpen, setSubagentModalOpen] = useState(false);
  const [modelAliases, setModelAliases] = useState({});
  const [customBaseUrl, setCustomBaseUrl] = useState("");

  useEffect(() => {
    if (apiKeys?.length > 0 && !selectedApiKey && !codexStatus?.config) {
      setSelectedApiKey(apiKeys[0].key);
    }
  }, [apiKeys, selectedApiKey, codexStatus?.config]);

  useEffect(() => {
    checkCodexStatus();
    fetchModelAliases();
  }, []);

  const fetchModelAliases = async () => {
    try {
      const res = await fetch("/api/models/alias");
      const data = await res.json();
      if (res.ok) setModelAliases(data.aliases || {});
    } catch (error) {
      console.error("Error fetching model aliases:", error);
    }
  };

  // Sync only when config content changes so local form edits are retained.
  useEffect(() => {
    const config = codexStatus?.config;
    if (config) {
      const { baseUrl, apiKey } = getCurrentCodexProviderSettings(config);
      setCustomBaseUrl(baseUrl);
      setSelectedApiKey(apiKey);

      const modelMatch = config.match(/^model\s*=\s*"([^"]+)"/m);
      if (modelMatch) setSelectedModel(modelMatch[1]);

      // Parse subagent settings
      const subagentModelMatch = config.match(/^default_subagent_model\s*=\s*"([^"]+)"/m);
      if (subagentModelMatch) setSubagentModel(subagentModelMatch[1]);
    }
  }, [codexStatus?.config]);

  const currentBaseUrl = getCurrentCodexProviderSettings(codexStatus?.config).baseUrl;

  const getConfigStatus = () => {
    if (!codexStatus?.installed) return null;
    if (!codexStatus.config) return "not_configured";
    return matchKnownEndpoint(currentBaseUrl) ? "configured" : "other";
  };

  const configStatus = getConfigStatus();

  const getEffectiveBaseUrl = () => {
    const url = (customBaseUrl || `${baseUrl}/v1`).replace(/\/+$/, "");
    // Ensure URL ends with /v1
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const getDisplayUrl = () => customBaseUrl || `${baseUrl}/v1`;

  const checkCodexStatus = async () => {
    setCheckingCodex(true);
    try {
      const res = await fetch("/api/cli-tools/codex-settings", { cache: "no-store" });
      const data = await res.json();
      setCodexStatus(data);
    } catch (error) {
      setCodexStatus({ installed: false, error: error.message });
    } finally {
      setCheckingCodex(false);
    }
  };

  const handleApplySettings = async () => {
    setApplying(true);
    setMessage(null);
    try {
      // Use sk_9router for localhost if no key, otherwise use selected key
      const keyToUse = (selectedApiKey && selectedApiKey.trim())
        ? selectedApiKey
        : (!cloudEnabled ? "sk_9router" : selectedApiKey);

      const res = await fetch("/api/cli-tools/codex-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: getEffectiveBaseUrl(),
          apiKey: keyToUse,
          model: selectedModel,
          subagentModel: subagentModel || selectedModel
        }),
      });
      const data = await res.json();
      if (res.ok) {
        // Remember the endpoint so it stays selectable next time
        rememberEndpoint(getEffectiveBaseUrl());
        setMessage({ type: "success", text: "Settings applied" });
        checkCodexStatus();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to apply settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setApplying(false);
    }
  };

  const handleResetSettings = async () => {
    setRestoring(true);
    setMessage(null);
    try {
      const res = await fetch("/api/cli-tools/codex-settings", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "Settings reset" });
        setSelectedModel("");
        setSubagentModel("");
        checkCodexStatus();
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
    setSelectedModel(model.value);
    // Auto-set subagent model if not set
    if (!subagentModel) {
      setSubagentModel(model.value);
    }
    setModalOpen(false);
  };

  const getManualConfigs = () => {
    const keyToUse = (selectedApiKey && selectedApiKey.trim())
      ? selectedApiKey
      : (!cloudEnabled ? "sk_9router" : "<API_KEY_FROM_DASHBOARD>");

    const effectiveSubagentModel = subagentModel || selectedModel;

    const configContent = `# 9Router Configuration for Codex CLI
model = "${selectedModel}"
model_provider = "9router"

[model_providers.9router]
name = "9Router"
base_url = "${getEffectiveBaseUrl()}"
wire_api = "responses"

[model_providers.9router.http_headers]
Authorization = "Bearer ${keyToUse}"

[agents]
default_subagent_model = "${effectiveSubagentModel}"
`;

    return [
      {
        filename: "~/.codex/config.toml",
        content: configContent,
      },
    ];
  };

  return (
    <>
      <ToolLayout
        tool={tool}
        ready={Boolean(codexStatus)}
        checking={checkingCodex}
        installed={codexStatus?.installed}
        state={configStatus}
        currentUrl={currentBaseUrl}
        statusError={codexStatus?.error}
        install={{ command: "npm install -g @openai/codex", verify: "codex" }}
        notes={tool.notes}
        message={message}
        onApply={handleApplySettings}
        applying={applying}
        applyDisabled={(!selectedApiKey && cloudEnabled && apiKeys.length > 0) || !selectedModel}
        applyHint="Choose a model before applying."
        onReset={handleResetSettings}
        resetting={restoring}
        resetDisabled={false}
        configs={getManualConfigs()}
        after={codexStatus?.installed ? (
          <CodexProfiles activeProviders={activeProviders} modelAliases={modelAliases} />
        ) : null}
        secret={previewKey(selectedApiKey, cloudEnabled)}
      >
        <ConnectionFields
          url={{ value: customBaseUrl || getDisplayUrl(), onChange: setCustomBaseUrl, requiresExternalUrl: tool.requiresExternalUrl, currentUrl: currentBaseUrl }}
          apiKey={selectedApiKey}
          onApiKeyChange={setSelectedApiKey}
          apiKeys={apiKeys}
        />
        <ModelField
          label="Model"
          value={selectedModel}
          onChange={setSelectedModel}
          onPick={() => setModalOpen(true)}
          canPick={Boolean(activeProviders?.length)}
        />
        <ModelField
          label="Subagent model"
          hint="Leave empty to use the main model."
          value={subagentModel}
          onChange={setSubagentModel}
          onPick={() => setSubagentModalOpen(true)}
          canPick={Boolean(activeProviders?.length)}
          placeholder={selectedModel || "provider/model-id"}
        />
      </ToolLayout>

      {modalOpen ? (
        <ModelSelectModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          onSelect={handleModelSelect}
          selectedModel={selectedModel}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title="Choose a model for Codex"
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
