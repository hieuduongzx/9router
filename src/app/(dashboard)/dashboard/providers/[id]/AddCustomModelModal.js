"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Badge, Button, Input, Modal, Select } from "@/shared/components";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { CAPACITY_META, STT_TRANSPORT_META, STT_TRANSPORTS } from "@/shared/constants/models";

const NO_CAPS = Object.fromEntries(Object.keys(CAPACITY_META).map((key) => [key, false]));

const TYPE_OPTIONS = [
  { value: "llm", label: "Chat" },
  { value: "stt", label: "Speech to text" },
];

/**
 * Add a model the provider has but the list doesn't. `onSave` resolves false to keep the dialog
 * open. Pass `kind` to fix the type (media pages); otherwise it is a choice. Mounted while open.
 */
export default function AddCustomModelModal({ storageAlias, displayAlias, kind, canChooseType = false, example = "gpt-4o-mini", onSave, onClose }) {
  const [modelId, setModelId] = useState("");
  const [type, setType] = useState(kind || "llm");
  const [caps, setCaps] = useState(NO_CAPS);
  const [transport, setTransport] = useState("");
  const [test, setTest] = useState(null); // null | { state: "testing" | "ok" | "error", error }
  const [saving, setSaving] = useState(false);

  const trimmed = modelId.trim();
  const id = [storageAlias, displayAlias].reduce(
    (value, alias) => (value.startsWith(`${alias}/`) ? value.slice(alias.length + 1) : value),
    trimmed,
  );

  const runTest = async () => {
    setTest({ state: "testing" });
    try {
      const response = await fetch("/api/models/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: `${storageAlias}/${id}`, kind: type }),
      });
      const data = await response.json();
      setTest(data.ok ? { state: "ok" } : { state: "error", error: data.error || "The model didn't answer" });
    } catch (error) {
      setTest({ state: "error", error: error.message });
    }
  };

  const save = async () => {
    if (!id || saving) return;
    setSaving(true);
    const saved = await onSave(id, {
      type,
      caps: type === "llm" ? caps : undefined,
      transport: type === "stt" && transport ? transport : undefined,
    });
    if (saved === false) setSaving(false);
  };

  return (
    <Modal
      isOpen
      onClose={saving ? undefined : onClose}
      title="Add a model"
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving} disabled={!id}>Add model</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-5">
        {canChooseType ? (
          <Select
            label="Type"
            value={type}
            options={TYPE_OPTIONS}
            onChange={(event) => { setType(event.target.value); setTest(null); }}
            hint={type === "stt" ? "Used at /v1/audio/transcriptions. It shows under Media providers." : undefined}
          />
        ) : null}
        <div className="flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <Input
              label="Model name"
              value={modelId}
              onChange={(event) => { setModelId(event.target.value); setTest(null); }}
              onKeyDown={(event) => { if (event.key === "Enter") save(); }}
              placeholder={example}
              className="min-w-0 flex-1"
              inputClassName="font-mono"
              spellCheck={false}
              autoFocus
            />
            <Button variant="outline" onClick={runTest} loading={test?.state === "testing"} disabled={!id}>Test</Button>
          </div>
          <p className="text-[13px] text-muted-foreground">
            <span>As the provider writes it. Clients will call</span>{" "}
            <code className="font-mono break-all text-foreground">{`${displayAlias}/${id || example}`}</code>
          </p>
          {test?.state === "ok" ? <Badge variant="success" dot className="self-start">Working</Badge> : null}
          {test?.state === "error" ? <p role="alert" className="text-[13px] break-words text-destructive">{test.error}</p> : null}
        </div>

        {canChooseType && type === "llm" ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-medium">What it can do</legend>
            {Object.entries(CAPACITY_META).map(([key, meta]) => (
              <label key={key} className="flex cursor-pointer items-start gap-2.5 text-sm">
                <Checkbox className="mt-0.5" checked={caps[key]} onCheckedChange={(checked) => setCaps((previous) => ({ ...previous, [key]: checked === true }))} />
                <span>
                  <span className="block font-medium">{meta.label}</span>
                  <span className="block text-[13px] text-muted-foreground">{meta.desc}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}

        {canChooseType && type === "stt" ? (
          <Select
            label="Connection type"
            value={transport}
            onChange={(event) => setTransport(event.target.value)}
            options={[{ value: "", label: "Provider default (REST)" }, ...STT_TRANSPORTS.map((entry) => ({ value: entry, label: STT_TRANSPORT_META[entry].label }))]}
          />
        ) : null}
      </div>
    </Modal>
  );
}

AddCustomModelModal.propTypes = {
  storageAlias: PropTypes.string.isRequired,
  displayAlias: PropTypes.string.isRequired,
  kind: PropTypes.string,
  canChooseType: PropTypes.bool,
  example: PropTypes.string,
  onSave: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
