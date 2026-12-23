"use client";


import { useState, useEffect, useRef } from "react";
import { rememberEndpoint, readPresets } from "./cliEndpointPresets";
import { matchKnownEndpoint } from "./cliEndpointMatch";
import { CLI_TOOLS } from "@/shared/constants/cliTools";
import { Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { ModelSelectModal, Select, TerminalBlock } from "@/shared/components";
import ConnectionFields from "./ConnectionFields";
import ToolLayout, { Field, ModelField, MoreSettings, previewKey, SwitchField, TOOL_STATES } from "./ToolLayout";

const ENDPOINT = "/api/cli-tools/hermes-settings";
const HERMES_ROLES = CLI_TOOLS.hermes?.roles || [];
const CLOUD_URL = process.env.NEXT_PUBLIC_CLOUD_URL;

export default function HermesToolCard({
  tool,
  hasActiveProviders,
  apiKeys,
  activeProviders,
  cloudEnabled,
}) {
  const [hermesStatus, setHermesStatus] = useState(null);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [roleModels, setRoleModels] = useState({});
  const [modalTarget, setModalTarget] = useState("default");
  const [modalOpen, setModalOpen] = useState(false);
  const [modelAliases, setModelAliases] = useState({});
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState("default");
  const [applyingAll, setApplyingAll] = useState(false);
  const [switching, setSwitching] = useState(false);
  // Audio transcription via 9router: stt.provider "openai" + base_url override points
  // Hermes' speech-to-text at /v1/audio/transcriptions (per-profile, saved with Apply).
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [sttModel, setSttModel] = useState("");
  const hasInitializedModel = useRef(false);

  const currentBaseUrl = hermesStatus?.settings?.model?.base_url || "";

  const getConfigStatus = () => {
    if (!hermesStatus?.installed) return null;
    const cfg = hermesStatus.settings?.model;
    if (!cfg?.base_url) return "not_configured";
    if (matchKnownEndpoint(cfg.base_url)) return "configured";
    return "other";
  };

  const configStatus = getConfigStatus();

  // Same three-state rule as the header, evaluated per profile from the list payload.
  const profileStatus = (p) => {
    if (p.has9Router || (p.baseUrl && matchKnownEndpoint(p.baseUrl, { cloudUrl: cloudEnabled ? CLOUD_URL : null }))) return "configured";
    if (p.baseUrl) return "other";
    return "not_configured";
  };

  useEffect(() => {
    if (apiKeys?.length > 0 && !selectedApiKey) {
      setSelectedApiKey(apiKeys[0].key);
    }
  }, [apiKeys, selectedApiKey]);

  const fetchProfiles = async () => {
    try {
      const res = await fetch("/api/cli-tools/hermes-profiles");
      const data = await res.json();
      if (res.ok) setProfiles(data.profiles || []);
    } catch (error) {
      console.error("Error fetching hermes profiles:", error);
    }
  };

  useEffect(() => {
    checkStatus();
    fetchModelAliases();
    fetchProfiles();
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

  useEffect(() => {
    if (hermesStatus?.installed && !hasInitializedModel.current) {
      hasInitializedModel.current = true;
      const cfg = hermesStatus.settings?.model;
      // Always reset both: stale values from the previously selected profile must not leak in.
      setSelectedModel(cfg?.default || "");
      const initial = {};
      if (hermesStatus.settings?.delegation?.model) initial.delegation = hermesStatus.settings.delegation.model;
      for (const [role, rcfg] of Object.entries(hermesStatus.settings?.auxiliary || {})) {
        if (rcfg?.model) initial[role] = rcfg.model;
      }
      setRoleModels(initial);
      setAudioEnabled(!!hermesStatus.has9RouterStt);
      setSttModel(hermesStatus.has9RouterStt ? hermesStatus.settings?.stt?.model || "" : "");
    }
  }, [hermesStatus]);

  const selectProfile = (name) => {
    if (name === activeProfile) return;
    setActiveProfile(name);
    hasInitializedModel.current = false;
    setSwitching(true);
    setMessage(null);
    setCustomBaseUrl("");
    setAudioEnabled(false);
    setSttModel("");
    checkStatus(name);
  };

  const checkStatus = async (profile = activeProfile) => {
    setChecking(true);
    try {
      const res = await fetch(`${ENDPOINT}?profile=${encodeURIComponent(profile)}`);
      const data = await res.json();
      if (res.ok) {
        setHermesStatus(data);
      } else {
        setMessage({ type: "error", text: data.error || "Failed to load Hermes settings" });
        if (res.status === 404) {
          // Profile disappeared (e.g. deleted in another tab) — fall back to default.
          fetchProfiles();
          setActiveProfile("default");
          if (profile !== "default") await checkStatus("default");
        }
      }
    } catch (error) {
      setHermesStatus({ installed: false, error: error.message });
    } finally {
      setChecking(false);
      setSwitching(false);
    }
  };

  const normalizeLocalhost = (url) => url.replace("://localhost", "://127.0.0.1");

  const getLocalBaseUrl = () => {
    if (typeof window !== "undefined") {
      return normalizeLocalhost(window.location.origin);
    }
    return "http://127.0.0.1:20128";
  };

  const getEffectiveBaseUrl = () => {
    const url = customBaseUrl || getLocalBaseUrl();
    return url.endsWith("/v1") ? url : `${url}/v1`;
  };

  const getKeyToUse = () =>
    selectedApiKey?.trim()
      || (apiKeys?.length > 0 ? apiKeys[0].key : null)
      || (!cloudEnabled ? "sk_9router" : null);

  const profileLabel = (name) => (name === "default" ? "default profile" : `profile "${name}"`);

  const handleApply = async () => {
    setApplying(true);
    setMessage(null);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: activeProfile,
          baseUrl: getEffectiveBaseUrl(),
          apiKey: getKeyToUse(),
          selections: [
            { role: "default", model: selectedModel },
            ...Object.entries(roleModels)
              .filter(([, model]) => model?.trim())
              .map(([role, model]) => ({ role, model: model.trim() })),
          ],
          // Always sent: Apply is also how the stt wiring gets turned off.
          audio: { enabled: audioEnabled, model: sttModel.trim() },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        // Remember the endpoint so it stays selectable next time
        rememberEndpoint(getEffectiveBaseUrl(), { cloudUrl: cloudEnabled ? CLOUD_URL : null });
        setMessage({ type: "success", text: `Settings applied to ${profileLabel(activeProfile)}` });
        checkStatus();
        fetchProfiles();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to apply settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setApplying(false);
    }
  };

  // Endpoint + API key across every profile. Each profile keeps its own model — only
  // profiles already routed through 9router are refreshed, the rest are reported.
  // The endpoint field mirrors whatever the active profile currently points at, so it can
  // hold a foreign provider URL (openrouter, ...) — propagating that to every profile would
  // be a mistake, hence the known-endpoint guard.
  const handleApplyAll = async () => {
    const endpoint = getEffectiveBaseUrl();
    const isKnown =
      matchKnownEndpoint(endpoint, { cloudUrl: cloudEnabled ? CLOUD_URL : null })
      || readPresets().some((p) => (p.baseUrl || "").replace(/\/+$/, "") === endpoint.replace(/\/+$/, ""));
    if (!isKnown) {
      setMessage({
        type: "error",
        text: `"${endpoint}" is not a Router2k endpoint. Choose the local or a saved endpoint before applying to all profiles.`,
      });
      return;
    }

    setApplyingAll(true);
    setMessage(null);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applyToAll: true,
          baseUrl: endpoint,
          apiKey: getKeyToUse(),
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (res.ok && data.bulk) {
        rememberEndpoint(endpoint, { cloudUrl: cloudEnabled ? CLOUD_URL : null });
        const skipped = (data.results || []).filter((r) => r.status !== "updated");
        if (skipped.length === 0) {
          setMessage({ type: "success", text: `Endpoint and API key applied to ${data.updated} profile(s).` });
        } else {
          const detail = skipped.map((r) => `${r.profile} — ${r.reason || r.status}`).join("; ");
          setMessage({
            type: data.updated > 0 ? "success" : "error",
            text: `Updated ${data.updated} profile(s), skipped ${skipped.length}: ${detail}`,
          });
        }
        fetchProfiles();
        checkStatus();
      } else {
        setMessage({ type: "error", text: data.error || "Failed to apply settings" });
      }
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setApplyingAll(false);
    }
  };

  const handleReset = async () => {
    setRestoring(true);
    setMessage(null);
    try {
      const res = await fetch(ENDPOINT, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: activeProfile }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: `Settings reset for ${profileLabel(activeProfile)}` });
        setSelectedModel("");
        setRoleModels({});
        setAudioEnabled(false);
        setSttModel("");
        checkStatus();
        fetchProfiles();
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
    if (modalTarget === "stt") {
      setSttModel(model.value);
    } else if (modalTarget === "default") {
      setSelectedModel(model.value);
    } else {
      setRoleModels((prev) => ({ ...prev, [modalTarget]: model.value }));
    }
    setModalOpen(false);
  };

  const activeCommand = profiles.find((profile) => profile.name === activeProfile)?.command || "hermes";

  const openModelModal = (target) => {
    setModalTarget(target);
    setModalOpen(true);
  };

  const getManualConfigs = () => {
    const keyToUse = (selectedApiKey && selectedApiKey.trim())
      ? selectedApiKey
      : (!cloudEnabled ? "sk_9router" : "<API_KEY_FROM_DASHBOARD>");

    const base = getEffectiveBaseUrl();
    const homeDir = activeProfile === "default" ? "~/.hermes" : `~/.hermes/profiles/${activeProfile}`;
    const runHint = profiles.find((p) => p.name === activeProfile)?.command || "hermes";
    let yamlContent = `# Run this profile: ${runHint}\nmodel:\n  default: "${selectedModel || "provider/model-id"}"\n  provider: "custom"\n  base_url: "${base}"\n  api_key: \${OPENAI_API_KEY}\n`;
    if (roleModels.delegation?.trim()) {
      yamlContent += `delegation:\n  model: "${roleModels.delegation.trim()}"\n  provider: "custom"\n  base_url: "${base}"\n  api_key: \${OPENAI_API_KEY}\n`;
    }
    const auxRoles = Object.entries(roleModels).filter(([role, model]) => role !== "delegation" && model?.trim());
    if (auxRoles.length > 0) {
      yamlContent += `auxiliary:\n${auxRoles.map(([role, model]) =>
        `  ${role}:\n    provider: "custom"\n    model: "${model.trim()}"\n    base_url: "${base}"\n    api_key: \${OPENAI_API_KEY}\n`
      ).join("")}`;
    }
    if (audioEnabled && sttModel.trim()) {
      yamlContent += `stt:\n  enabled: true\n  provider: "openai"\n  openai:\n    model: "${sttModel.trim()}"\n    base_url: "${base}"\n    api_key: \${OPENAI_API_KEY}\n`;
    }
    const envContent = `OPENAI_API_KEY=${keyToUse}\n`;

    return [
      { filename: `${homeDir}/config.yaml`, content: yamlContent },
      { filename: `${homeDir}/.env`, content: envContent },
    ];
  };

  return (
    <>
      <ToolLayout
        tool={tool}
        ready={Boolean(hermesStatus) && !switching}
        checking={checking}
        installed={hermesStatus?.installed}
        state={configStatus}
        currentUrl={currentBaseUrl}
        statusError={hermesStatus?.error}
        install={{ command: "curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash" }}
        notes={tool.notes}
        message={message}
        onApply={handleApply}
        applying={applying}
        applyDisabled={!selectedModel || (audioEnabled && !sttModel.trim())}
        applyHint={selectedModel ? "Choose a transcription model before applying." : "Choose a default model before applying."}
        onReset={handleReset}
        resetting={restoring}
        resetDisabled={!hermesStatus?.has9Router && !hermesStatus?.has9RouterStt}
        extraActions={profiles.length > 1 ? (
          <Button type="button" variant="outline" onClick={handleApplyAll} disabled={applyingAll}>
            {applyingAll ? <Loader2 aria-hidden className="animate-spin" /> : null}
            <span>Update all profiles</span>
          </Button>
        ) : null}
        configs={getManualConfigs()}
        secret={previewKey(selectedApiKey, cloudEnabled)}
      >
        {profiles.length > 1 ? (
          <Field
            label="Profile"
            hint="Every profile is its own agent with its own model. Update all profiles changes only their endpoint and key."
            htmlFor="hermes-profile"
          >
            <div className="grid gap-2">
              <Select
                id="hermes-profile"
                value={activeProfile}
                onChange={(event) => selectProfile(event.target.value)}
                options={profiles.map((profile) => ({
                  value: profile.name,
                  label: `${profile.displayName || profile.name} (${TOOL_STATES[profileStatus(profile)].label})`,
                }))}
              />
              <TerminalBlock command={activeCommand} />
            </div>
          </Field>
        ) : null}
        <ConnectionFields
          url={{ value: customBaseUrl || getEffectiveBaseUrl(), onChange: setCustomBaseUrl, requiresExternalUrl: tool.requiresExternalUrl, currentUrl: currentBaseUrl }}
          apiKey={selectedApiKey}
          onApiKeyChange={setSelectedApiKey}
          apiKeys={apiKeys}
        />
        <ModelField
          label="Default model"
          value={selectedModel}
          onChange={setSelectedModel}
          onPick={() => openModelModal("default")}
          canPick={hasActiveProviders}
        />
        <SwitchField
          label="Transcribe audio through Router2k"
          hint="Sends this profile's voice and audio to /v1/audio/transcriptions, so the usage is counted here."
          checked={audioEnabled}
          onChange={setAudioEnabled}
        />
        {audioEnabled ? (
          <ModelField
            label="Transcription model"
            value={sttModel}
            onChange={setSttModel}
            onPick={() => openModelModal("stt")}
            canPick={hasActiveProviders}
            placeholder="provider/whisper-model-id"
          />
        ) : null}
        <MoreSettings label="Models for specific roles" hint="A role left empty uses the default model.">
          {HERMES_ROLES.map((role) => (
            <ModelField
              key={role.id}
              label={role.label}
              value={roleModels[role.id] || ""}
              onChange={(value) => setRoleModels((prev) => ({ ...prev, [role.id]: value }))}
              onPick={() => openModelModal(role.id)}
              canPick={hasActiveProviders}
              placeholder={selectedModel || "Default model"}
            />
          ))}
        </MoreSettings>
      </ToolLayout>

      {modalOpen ? (
        <ModelSelectModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          onSelect={handleModelSelect}
          selectedModel={modalTarget === "stt" ? sttModel : modalTarget === "default" ? selectedModel : roleModels[modalTarget] || ""}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          kindFilter={modalTarget === "stt" ? "stt" : undefined}
          title={modalTarget === "stt" ? "Choose a transcription model" : "Choose a model for Hermes Agent"}
        />
      ) : null}
    </>
  );
}
