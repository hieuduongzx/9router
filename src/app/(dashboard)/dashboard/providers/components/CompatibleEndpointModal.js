"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Badge, Button, Input, Modal, Select } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { requestJson } from "../request";

const DIALECTS = {
  openai: {
    type: "openai-compatible",
    word: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    prefix: "oc-prod",
    model: "gpt-4o-mini",
  },
  anthropic: {
    type: "anthropic-compatible",
    word: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    prefix: "ac-prod",
    model: "claude-sonnet-4-5",
  },
};

const API_TYPES = [
  { value: "chat", label: "Chat Completions" },
  { value: "responses", label: "Responses API" },
];

/**
 * A provider that speaks the OpenAI or Anthropic API at its own address: add one, or edit it
 * when `node` is given. Mounted while open. `onSubmit` rejects with the message to show.
 */
export default function CompatibleEndpointModal({ dialect, node, onSubmit, onClose }) {
  const config = DIALECTS[dialect];
  const isEdit = Boolean(node);
  const [form, setForm] = useState({
    name: node?.name || "",
    prefix: node?.prefix || "",
    baseUrl: node?.baseUrl || config.baseUrl,
    apiType: node?.apiType || "chat",
  });
  const [apiKey, setApiKey] = useState("");
  const [modelId, setModelId] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (patch) => setForm((previous) => ({ ...previous, ...patch }));
  const complete = [form.name, form.prefix, form.baseUrl].every((value) => value.trim());

  const check = async () => {
    setChecking(true);
    try {
      setCheckResult(await requestJson("/api/provider-nodes/validate", {
        method: "POST",
        body: { baseUrl: form.baseUrl, apiKey, type: config.type, modelId: modelId.trim() || undefined },
      }));
    } catch (checkError) {
      setCheckResult({ valid: false, error: checkError.message });
    } finally {
      setChecking(false);
    }
  };

  const submit = async () => {
    if (!complete || saving) return;
    setSaving(true);
    setError("");
    const { apiType, ...rest } = form;
    const endpoint = dialect === "openai" ? { ...rest, apiType } : rest;
    try {
      await onSubmit(isEdit ? endpoint : {
        ...endpoint,
        type: config.type,
        apiKey: apiKey.trim() || undefined,
        testStatus: checkResult?.valid ? "active" : "unknown",
      });
    } catch (submitError) {
      setError(submitError.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title={isEdit ? "Edit endpoint" : `Add an ${config.word}-compatible provider`}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={submit} loading={saving} disabled={!complete}>{isEdit ? "Save" : "Add provider"}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        <Input label="Name" value={form.name} onChange={(event) => set({ name: event.target.value })} placeholder="My provider" />
        <Input
          label="Prefix"
          value={form.prefix}
          onChange={(event) => set({ prefix: event.target.value })}
          placeholder={config.prefix}
          hint={`Goes before each model name, like ${form.prefix.trim() || config.prefix}/${config.model}.`}
        />
        <Input
          label="Base URL"
          value={form.baseUrl}
          onChange={(event) => { setCheckResult(null); set({ baseUrl: event.target.value }); }}
          placeholder={config.baseUrl}
          hint={dialect === "anthropic" ? "Usually ends in /v1. Router2k adds /messages." : "Usually ends in /v1."}
        />
        {dialect === "openai" ? (
          <Select label="API type" options={API_TYPES} value={form.apiType} onChange={(event) => set({ apiType: event.target.value })} />
        ) : null}

        <div className="flex flex-col gap-5 border-t pt-5">
          <Input
            label="API key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => { setCheckResult(null); setApiKey(event.target.value); }}
            hint={isEdit ? "Only for the check below. It is not saved." : "Optional. Saved as the first connection."}
          />
          <Input
            label="Model to check with"
            value={modelId}
            onChange={(event) => { setCheckResult(null); setModelId(event.target.value); }}
            placeholder={config.model}
            hint="Optional. Needed when the provider has no model list."
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" onClick={check} loading={checking} disabled={!apiKey || !form.baseUrl.trim()}>Check</Button>
            {checkResult ? (
              <span role="status" className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]">
                <Badge variant={checkResult.valid ? "success" : "error"} dot>{checkResult.valid ? "Working" : "Failed"}</Badge>
                {checkResult.valid && checkResult.method === "chat" ? <span className="text-muted-foreground">Checked with a test request.</span> : null}
                {!checkResult.valid && checkResult.error ? <span className="min-w-0 break-words text-destructive">{checkResult.error}</span> : null}
              </span>
            ) : null}
          </div>
        </div>
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
    </Modal>
  );
}

CompatibleEndpointModal.propTypes = {
  dialect: PropTypes.oneOf(["openai", "anthropic"]).isRequired,
  node: PropTypes.object,
  onSubmit: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
