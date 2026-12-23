"use client";

import { useState, useEffect, useRef } from "react";
import { rememberEndpoint } from "./cliEndpointPresets";
import { matchKnownEndpoint } from "./cliEndpointMatch";
import { stripModelContextMarker } from "open-sse/utils/modelMarkers.js";
import { ModelSelectModal, Select } from "@/shared/components";
import { claudeCompactConfig, isValidClaudeCompactModel } from "@/shared/constants/cliTools";
import ConnectionFields from "./ConnectionFields";
import ToolLayout, { Field, ModelField, previewKey, SwitchField } from "./ToolLayout";

const CLOUD_URL = process.env.NEXT_PUBLIC_CLOUD_URL;

// Kept beside the model mappings, but written as a request header rather than an env model.
const COMPACT_ALIAS = "compact";

// Auto-compact window presets (CLAUDE_CODE_AUTO_COMPACT_WINDOW, valid 100K–1M).
// UI shows the round number; the value written is nudged down 2K to stay safely
// under the upstream hard cap.
const CONTEXT_OPTIONS = [
  { label: "Default", value: "" },
  { label: "200K", value: "198000" },
  { label: "300K", value: "298000" },
  { label: "500K", value: "498000" },
  { label: "700K", value: "698000" },
];

// Claude Code assumes a model's window is 200K unless the name carries the `[1m]`
// marker, which is why the 1M auto-compact preset only takes effect once the
// marker is applied.

export default function ClaudeToolCard({
  tool,
  activeProviders,
  modelMappings,
  onModelMappingChange,
  baseUrl,
  hasActiveProviders,
  apiKeys,
  cloudEnabled,
}) {
  const [claudeStatus, setClaudeStatus] = useState(null);
  const [checkingClaude, setCheckingClaude] = useState(false);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [currentEditingAlias, setCurrentEditingAlias] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState("");
  const [modelAliases, setModelAliases] = useState({});
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [ccFilterNaming, setCcFilterNaming] = useState(false);
  const [exaMcpEnabled, setExaMcpEnabled] = useState(false);
  const [autoCompactWindow, setAutoCompactWindow] = useState("");
  const [oneMContext, setOneMContext] = useState(false);
  const hasInitializedModels = useRef(false);
  const compactModel = modelMappings[COMPACT_ALIAS] || "";
  const compactModelInvalid = Boolean(compactModel) && !isValidClaudeCompactModel(compactModel);
  const editingName = currentEditingAlias === COMPACT_ALIAS
    ? "compact model"
    : tool.defaultModels.find((model) => model.alias === currentEditingAlias)?.name || "model";

  // Claude Code only string-matches the marker against the model name, so it
  // applies to any id — the user decides which models are worth declaring as 1M.
  // Stripping first keeps repeated toggles from stacking `[1m][1m]`.
  const withContextMarker = (value, enabled) => {
    const { model } = stripModelContextMarker(value);
    return enabled ? `${model}[1m]` : model;
  };

  // Rewrite the mappings in place on toggle, so the inputs show what will be
  // written without waiting for Apply.
  const handleOneMContextToggle = (enabled) => {
    setOneMContext(enabled);
    tool.defaultModels.forEach((model) => {
      const current = modelMappings[model.alias];
      if (current) onModelMappingChange(model.alias, withContextMarker(current, enabled));
    });
  };

  const currentBaseUrl = claudeStatus?.settings?.env?.ANTHROPIC_BASE_URL || "";

  const getConfigStatus = () => {
    if (!claudeStatus?.installed) return null;
    const currentUrl = claudeStatus.settings?.env?.ANTHROPIC_BASE_URL;
    if (!currentUrl) return "not_configured";
    if (matchKnownEndpoint(currentUrl, { cloudUrl: cloudEnabled ? CLOUD_URL : null })) return "configured";
    return "other";
  };

  const configStatus = getConfigStatus();

  useEffect(() => {
    if (apiKeys?.length > 0 && !selectedApiKey) {
      setSelectedApiKey(apiKeys[0].key);
    }
  }, [apiKeys, selectedApiKey]);

  useEffect(() => {
    const v = claudeStatus?.settings?.env?.CLAUDE_CODE_AUTO_COMPACT_WINDOW;
    setAutoCompactWindow(v || "");
  }, [claudeStatus?.settings?.env?.CLAUDE_CODE_AUTO_COMPACT_WINDOW]);

  useEffect(() => {
    const env = claudeStatus?.settings?.env;
    if (!env) return;
    setOneMContext(tool.defaultModels.some((model) => env[model.envKey]?.endsWith("[1m]")));
  }, [claudeStatus?.settings?.env, tool.defaultModels]);

  useEffect(() => {
    checkClaudeStatus();
    fetchModelAliases();
  }, []);

  useEffect(() => {
    fetch("/api/settings").then(r => r.json()).then(data => {
      setCcFilterNaming(!!data.ccFilterNaming);
    }).catch(() => {});
  }, []);

  const handleCcFilterNamingToggle = async (value) => {
    setCcFilterNaming(value);
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ccFilterNaming: value }),
    }).catch(() => {});
  };

  const fetchModelAliases = async () => {
    try {
      const res = await fetch("/api/models/alias");
      const data = await res.json();
      if (res.ok) setModelAliases(data.aliases || {});
    } catch (error) {
      console.error("Error fetching model aliases:", error);
    }
  };

  useEffect(() => {
    if (claudeStatus?.installed && !hasInitializedModels.current) {
      hasInitializedModels.current = true;
      const env = claudeStatus.settings?.env || {};

      tool.defaultModels.forEach((model) => {
        if (model.envKey) {
          // Kept verbatim (marker included) so the input matches what is on disk;
          // withContextMarker strips before appending, so re-applying cannot double it.
          const value = env[model.envKey] || model.defaultValue || "";
          // Only sync initial values from file once
          if (value) {
            onModelMappingChange(model.alias, value);
          }
        }
      });
      onModelMappingChange(COMPACT_ALIAS, claudeStatus.compactModel || "");
      // Restore key from settings.json; ApiKeySelect matches it against saved presets
      const tokenFromFile = env.ANTHROPIC_AUTH_TOKEN;
      if (tokenFromFile) {
        setSelectedApiKey(tokenFromFile);
      }
    }
  }, [claudeStatus, apiKeys, tool.defaultModels, onModelMappingChange]);

  const checkClaudeStatus = async () => {
    setCheckingClaude(true);
    try {
      const res = await fetch("/api/cli-tools/claude-settings");
      const data = await res.json();
      setClaudeStatus(data);
      setExaMcpEnabled(!!data.exaMcpEnabled);
    } catch (error) {
      setClaudeStatus({ installed: false, error: error.message });
    } finally {
      setCheckingClaude(false);
    }
  };

  const getEffectiveBaseUrl = () => {
    const url = customBaseUrl || baseUrl;
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const getDisplayUrl = () => {
    const url = customBaseUrl || baseUrl;
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const handleApplySettings = async () => {
    setApplying(true);
    setMessage(null);
    try {
      const env = { ANTHROPIC_BASE_URL: getEffectiveBaseUrl() };

      // Get key from dropdown, fallback to first key or sk_9router for localhost
      const keyToUse = selectedApiKey?.trim()
        || (apiKeys?.length > 0 ? apiKeys[0].key : null)
        || (!cloudEnabled ? "sk_9router" : null);

      if (keyToUse) {
        env.ANTHROPIC_AUTH_TOKEN = keyToUse;
      }

      tool.defaultModels.forEach((model) => {
        const targetModel = modelMappings[model.alias];
        // Written verbatim — the input may hold a marker typed by hand, and the
        // toggle already decided the marker when it was flipped.
        if (targetModel && model.envKey) env[model.envKey] = targetModel;
      });
      if (autoCompactWindow) {
        env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = autoCompactWindow;
      }
      const res = await fetch("/api/cli-tools/claude-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ env, exaMcpEnabled, autoCompactWindow, compactModel }),
      });
      const data = await res.json();
      if (res.ok) {
        // Remember the endpoint so it stays selectable next time
        rememberEndpoint(getEffectiveBaseUrl());
        const compactChanged = compactModel.trim() !== (claudeStatus?.compactModel || "");
        setMessage({
          type: "success",
          text: compactChanged ? "Settings applied. Restart Claude Code to use the new compact model." : "Settings applied",
        });
        await checkClaudeStatus();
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
      const res = await fetch("/api/cli-tools/claude-settings", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "Settings reset" });
        tool.defaultModels.forEach((model) => onModelMappingChange(model.alias, model.defaultValue || ""));
        setSelectedApiKey("");
        setExaMcpEnabled(false);
        setAutoCompactWindow("");
        setOneMContext(false);
        onModelMappingChange(COMPACT_ALIAS, "");
        await checkClaudeStatus();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to reset settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setRestoring(false);
    }
  };

  const openModelSelector = (alias) => {
    setCurrentEditingAlias(alias);
    setModalOpen(true);
  };

  const handleModelSelect = (model) => {
    if (currentEditingAlias) onModelMappingChange(currentEditingAlias, model.value);
  };

  // Generate settings.json content for manual copy
  const getManualConfigs = () => {
    const keyToUse = (selectedApiKey && selectedApiKey.trim())
      ? selectedApiKey
      : (!cloudEnabled ? "sk_9router" : "<API_KEY_FROM_DASHBOARD>");
    const env = { ANTHROPIC_BASE_URL: getEffectiveBaseUrl(), ANTHROPIC_AUTH_TOKEN: keyToUse };
    tool.defaultModels.forEach((model) => {
      const targetModel = modelMappings[model.alias];
      if (targetModel && model.envKey) env[model.envKey] = targetModel;
    });
    if (autoCompactWindow) {
      env.CLAUDE_CODE_AUTO_COMPACT_WINDOW = autoCompactWindow;
    }
    const compact = compactModel && !compactModelInvalid
      ? claudeCompactConfig(compactModel, claudeStatus?.settings || {})
      : {};

    return [
      {
        filename: "~/.claude/settings.json",
        content: JSON.stringify({ hasCompletedOnboarding: true, ...compact, env: { ...env, ...compact.env } }, null, 2),
      },
    ];
  };

  return (
    <>
      <ToolLayout
        tool={tool}
        ready={Boolean(claudeStatus)}
        checking={checkingClaude}
        installed={claudeStatus?.installed}
        state={configStatus}
        currentUrl={currentBaseUrl}
        statusError={claudeStatus?.error}
        install={{ command: "npm install -g @anthropic-ai/claude-code", verify: "claude" }}
        notes={tool.notes}
        message={message}
        onApply={handleApplySettings}
        applying={applying}
        applyDisabled={!hasActiveProviders || compactModelInvalid}
        applyHint={compactModelInvalid ? "Fix the compact model before applying." : "Connect a provider before applying."}
        onReset={handleResetSettings}
        resetting={restoring}
        resetDisabled={!claudeStatus?.has9Router}
        configs={getManualConfigs()}
        secret={previewKey(selectedApiKey, cloudEnabled)}
      >
        <ConnectionFields
          url={{ value: customBaseUrl || getDisplayUrl(), onChange: setCustomBaseUrl, requiresExternalUrl: tool.requiresExternalUrl, currentUrl: currentBaseUrl }}
          apiKey={selectedApiKey}
          onApiKeyChange={setSelectedApiKey}
          apiKeys={apiKeys}
        />
        {tool.defaultModels.map((model) => (
          <ModelField
            key={model.alias}
            label={model.name}
            value={modelMappings[model.alias] || ""}
            onChange={(value) => onModelMappingChange(model.alias, value)}
            onPick={() => openModelSelector(model.alias)}
            canPick={hasActiveProviders}
          />
        ))}
        <ModelField
          label="Compact model"
          hint="Summarizes long conversations. A cheaper model works well here."
          value={compactModel}
          onChange={(value) => onModelMappingChange(COMPACT_ALIAS, value)}
          onPick={() => openModelSelector(COMPACT_ALIAS)}
          canPick={hasActiveProviders}
          placeholder="Same as the chat model"
          error={compactModelInvalid ? "Use a single model id, without commas or accented characters." : ""}
        />
        <Field label="Compact at" hint="How full the conversation gets before Claude Code summarizes it." htmlFor="claude-auto-compact">
          <Select
            id="claude-auto-compact"
            value={autoCompactWindow}
            onChange={(event) => setAutoCompactWindow(event.target.value)}
            options={CONTEXT_OPTIONS}
          />
        </Field>
        <SwitchField
          label="1M context"
          hint="Adds [1m] to every mapped model. Without it Claude Code assumes 200K tokens. Turn it on only if the models really accept 1M."
          checked={oneMContext}
          onChange={handleOneMContextToggle}
        />
        <SwitchField
          label="Web search through Exa"
          hint="Adds the Exa MCP server to ~/.claude.json so models other than Claude can search the web. Restart Claude Code after applying."
          checked={exaMcpEnabled}
          onChange={setExaMcpEnabled}
        />
        <SwitchField
          label="Answer naming requests locally"
          hint="Claude Code asks a model to name each conversation. Router2k can answer that itself and save the tokens. This applies to the whole gateway and saves right away."
          checked={ccFilterNaming}
          onChange={handleCcFilterNamingToggle}
        />
      </ToolLayout>

      {modalOpen ? (
        <ModelSelectModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          onSelect={handleModelSelect}
          selectedModel={currentEditingAlias ? modelMappings[currentEditingAlias] : null}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title={`Choose a model for ${editingName}`}
        />
      ) : null}
    </>
  );
}
