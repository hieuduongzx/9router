"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Badge, Button, Input, Modal } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";

async function sendJson(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Could not save the provider");
  return data;
}

function EmbeddingForm({ node, onClose, onCreated, onSaved }) {
  const isEdit = Boolean(node);
  const [form, setForm] = useState({
    name: node?.name || "",
    prefix: node?.prefix || "",
    baseUrl: node?.baseUrl || DEFAULT_BASE_URL,
  });
  const [apiKey, setApiKey] = useState("");
  const [modelId, setModelId] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (patch) => setForm((previous) => ({ ...previous, ...patch }));
  const complete = Object.values(form).every((value) => value.trim());

  const save = async () => {
    if (!complete || saving) return;
    setSaving(true);
    setError("");
    try {
      const data = isEdit
        ? await sendJson(`/api/provider-nodes/${node.id}`, "PUT", form)
        : await sendJson("/api/provider-nodes", "POST", { ...form, type: "custom-embedding" });
      if (isEdit) onSaved?.(data.node);
      else onCreated?.(data.node);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const check = async () => {
    setChecking(true);
    try {
      setCheckResult(await sendJson("/api/provider-nodes/validate", "POST", {
        baseUrl: form.baseUrl,
        apiKey,
        type: "custom-embedding",
        modelId: modelId.trim() || undefined,
      }));
    } catch (checkError) {
      setCheckResult({ valid: false, error: checkError.message });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal
      isOpen
      title={isEdit ? "Edit embedding provider" : "Add an embedding provider"}
      onClose={saving ? undefined : onClose}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving} disabled={!complete}>{isEdit ? "Save" : "Add provider"}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        <Input label="Name" value={form.name} onChange={(event) => set({ name: event.target.value })} placeholder="Voyage AI" />
        <Input
          label="Prefix"
          value={form.prefix}
          onChange={(event) => set({ prefix: event.target.value })}
          placeholder="voyage"
          hint={`Goes before each model name, like ${form.prefix.trim() || "voyage"}/voyage-3.`}
        />
        <Input
          label="Base URL"
          value={form.baseUrl}
          onChange={(event) => { setCheckResult(null); set({ baseUrl: event.target.value }); }}
          placeholder="https://api.voyageai.com/v1"
          hint="Any API that follows OpenAI's embeddings format, such as Voyage, Jina or Mistral."
        />
        <div className="flex flex-col gap-5 border-t pt-5">
          <p className="text-sm text-muted-foreground">Check it with one test request. The key is not saved.</p>
          <Input label="API key" type="password" autoComplete="off" value={apiKey} onChange={(event) => { setCheckResult(null); setApiKey(event.target.value); }} />
          <Input label="Model name" value={modelId} onChange={(event) => { setCheckResult(null); setModelId(event.target.value); }} placeholder="voyage-3" />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" onClick={check} loading={checking} disabled={!apiKey || !modelId.trim() || !form.baseUrl.trim()}>Check</Button>
            {checkResult ? (
              <span role="status" className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]">
                <Badge variant={checkResult.valid ? "success" : "error"} dot>{checkResult.valid ? "Working" : "Failed"}</Badge>
                {checkResult.valid && checkResult.dimensions ? <span className="text-muted-foreground">{`${checkResult.dimensions} dimensions`}</span> : null}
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

const nodeShape = PropTypes.shape({
  id: PropTypes.string,
  name: PropTypes.string,
  prefix: PropTypes.string,
  baseUrl: PropTypes.string,
});

EmbeddingForm.propTypes = {
  node: nodeShape,
  onClose: PropTypes.func.isRequired,
  onCreated: PropTypes.func,
  onSaved: PropTypes.func,
};

/** Adds a custom embedding endpoint, or edits `node`. The form mounts per opening. */
export default function AddCustomEmbeddingModal({ isOpen, ...props }) {
  return isOpen ? <EmbeddingForm {...props} /> : null;
}

AddCustomEmbeddingModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onCreated: PropTypes.func,
  onSaved: PropTypes.func,
  node: nodeShape,
};
