"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { ExternalLink } from "lucide-react";
import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import { ConnectError } from "@/shared/components/ConnectDialog";
import { useShellPath } from "@/shared/hooks/useShellPath";

// Provider-declared extra credential for quota reads (registry `usageCredential`).
// Write-only by design: stored values never come back from the server, so leaving
// a field empty keeps whatever is already saved for that key. The parent mounts
// this only while the dialog is open, so state starts blank on every opening.
export default function UsageCredentialModal({
  isOpen,
  connection,
  credential,
  onClose,
  onSaved,
}) {
  const shellPath = useShellPath();
  const [values, setValues] = useState(() => {
    const initial = {};
    for (const field of credential?.fields || []) initial[field.key] = "";
    return initial;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const fields = credential?.fields || [];

  const handleSave = async () => {
    if (!connection?.id) return;
    const providerSpecificData = {};
    for (const field of fields) {
      const value = (values[field.key] || "").trim();
      if (!value) {
        if (field.required) {
          setError(`${field.label} is required.`);
          return;
        }
        continue;
      }
      providerSpecificData[field.key] = value;
    }
    if (Object.keys(providerSpecificData).length === 0) {
      setError("Enter a value to save.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/providers/${connection.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerSpecificData }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error || `Save failed (HTTP ${res.status}).`);
        return;
      }
      onSaved?.();
      onClose?.();
    } catch {
      setError("Save failed. Check that the gateway is reachable.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={credential?.title || "Credential"}
      description={credential?.prompt}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="usage-credential" loading={saving}>Save</Button>
        </>
      }
    >
      <form
        id="usage-credential"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          handleSave();
        }}
      >
        {fields.map((field) => (
          <Input
            key={field.key}
            label={field.label}
            type={field.secret ? "password" : "text"}
            placeholder={field.placeholder}
            hint={field.hint}
            value={values[field.key] || ""}
            onChange={(event) =>
              setValues((prev) => ({ ...prev, [field.key]: event.target.value }))
            }
            autoComplete="off"
            spellCheck={false}
            disabled={saving}
            required={field.required}
          />
        ))}
        <p className="text-[13px] text-muted-foreground">Saved values are never shown again. Leave a field empty to keep what is saved.</p>
        <ConnectError>{error}</ConnectError>
        {credential?.helpUrl ? (
          <a
            href={shellPath(credential.helpUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 self-start rounded-sm text-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            <span>{credential.helpLabel || "Where to get this key"}</span>
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : null}
      </form>
    </Modal>
  );
}

UsageCredentialModal.propTypes = {
  isOpen: PropTypes.bool,
  connection: PropTypes.object,
  credential: PropTypes.shape({
    title: PropTypes.string,
    prompt: PropTypes.string,
    helpUrl: PropTypes.string,
    helpLabel: PropTypes.string,
    fields: PropTypes.arrayOf(
      PropTypes.shape({
        key: PropTypes.string.isRequired,
        label: PropTypes.string.isRequired,
        placeholder: PropTypes.string,
        hint: PropTypes.string,
        secret: PropTypes.bool,
        required: PropTypes.bool,
      })
    ),
  }),
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};
