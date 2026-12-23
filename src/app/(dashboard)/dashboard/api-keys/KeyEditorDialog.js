"use client";

import { useId, useState } from "react";
import PropTypes from "prop-types";

import { Button, Input, Modal } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { API_KEY_NAME_MAX_LENGTH, API_KEY_NOTE_MAX_LENGTH } from "@/shared/constants/apiKeys.js";
import { KEY_ACCESS_UNRESTRICTED } from "@/shared/constants/keyAccess.js";
import { fetchJson } from "../components/format";
import KeyAccessControls from "../endpoint/components/KeyAccessControls";
import KeyLimitFields, { limitFormError, limitFormFromKey, limitPayloadFromForm } from "../endpoint/components/KeyLimitFields";
import { keyEditPatch } from "../endpoint/components/keyAccessDraft";

const JSON_HEADERS = { "Content-Type": "application/json" };

/**
 * Creates a key, or edits `apiKey` when one is given. Mount it fresh each time
 * it opens: the form state starts from the props.
 */
export default function KeyEditorDialog({ apiKey = null, onClose, onCreated, onSaved }) {
  const formId = useId();
  const [name, setName] = useState(apiKey?.name || "");
  const [note, setNote] = useState(apiKey?.note || "");
  const [limits, setLimits] = useState(() => limitFormFromKey(apiKey));
  const [access, setAccess] = useState(apiKey?.access || KEY_ACCESS_UNRESTRICTED);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const edit = (setter) => (value) => {
    setter(value);
    setError("");
  };

  const create = async () => {
    const created = await fetchJson("/api/keys", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: name.trim(), ...limitPayloadFromForm(limits) }),
    });
    // The create call takes name, limit and expiry only; the rest follows as an
    // edit. If that fails the key exists and is wider than asked, so say so.
    const rest = {};
    if (note.trim()) rest.note = note.trim();
    if (access.restricted) rest.access = access;
    let incomplete = false;
    if (Object.keys(rest).length) {
      try {
        await fetchJson(`/api/keys/${created.id}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(rest) });
      } catch {
        incomplete = true;
      }
    }
    await onCreated({ key: created.key, incomplete });
  };

  const save = async () => {
    const patch = keyEditPatch(apiKey, { name, note, access, ...limitPayloadFromForm(limits) });
    if (Object.keys(patch).length) {
      await fetchJson(`/api/keys/${apiKey.id}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(patch) });
    }
    await onSaved(Object.keys(patch).length > 0);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving || !name.trim()) return;
    const invalid = limitFormError(limits);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSaving(true);
    try {
      await (apiKey ? save() : create());
    } catch (reason) {
      setError(reason.message || "The key was not saved. Try again.");
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      size="lg"
      title={apiKey ? "Edit key" : "Create key"}
      closeOnOverlay={false}
      onClose={() => !saving && onClose()}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form={formId} loading={saving} disabled={!name.trim()}>
            {apiKey ? "Save changes" : "Create key"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit}>
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-6">
          <Input
            label="Name"
            value={name}
            onChange={(event) => edit(setName)(event.target.value)}
            placeholder="my-laptop"
            hint="Name it after the app or machine that will use it."
            maxLength={API_KEY_NAME_MAX_LENGTH}
            autoFocus
            required
          />
          <KeyLimitFields idPrefix={formId} value={limits} onChange={edit(setLimits)} />
          <KeyAccessControls access={access} onChange={edit(setAccess)} />
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor={`${formId}-note`}>Note</Label>
              {note.length > API_KEY_NOTE_MAX_LENGTH * 0.8 ? (
                <span className="text-xs text-muted-foreground">{note.length}/{API_KEY_NOTE_MAX_LENGTH}</span>
              ) : null}
            </div>
            <Textarea
              id={`${formId}-note`}
              rows={2}
              value={note}
              onChange={(event) => edit(setNote)(event.target.value)}
              placeholder="What is this key for?"
              maxLength={API_KEY_NOTE_MAX_LENGTH}
            />
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </fieldset>
      </form>
    </Modal>
  );
}

KeyEditorDialog.propTypes = {
  apiKey: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onCreated: PropTypes.func,
  onSaved: PropTypes.func,
};
