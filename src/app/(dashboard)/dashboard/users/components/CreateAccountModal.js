"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import Select from "@/shared/components/Select";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { createAccount } from "./accountApi";

const EMPTY = { username: "", email: "", password: "", role: "user", credit: "" };

/** 16 random characters, without the ones that are easy to misread. */
function generatePassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(64));
  // Bytes past the last whole multiple would favour the first letters.
  return Array.from(bytes).filter((byte) => byte < 256 - (256 % letters.length)).slice(0, 16).map((byte) => letters[byte % letters.length]).join("");
}

/** Mount only while open, so each new account starts from an empty form. */
export default function CreateAccountModal({ onClose, onCreated }) {
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [created, setCreated] = useState(null);
  const { copied, copy } = useCopyToClipboard();
  const set = (field) => (event) => setDraft((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const credit = draft.credit === "" ? 0 : Number(draft.credit);
    if (!Number.isFinite(credit) || credit < 0) {
      setError("Starting balance must be 0 or more.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const user = await createAccount({
        username: draft.username,
        email: draft.email,
        password: draft.password,
        role: draft.role,
        initialCreditCents: Math.round(credit * 100),
      });
      onCreated();
      setCreated(user);
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  };

  if (created) {
    const details = [["Sign-in page", `${window.location.origin}/login`], ["Username", created.username], ["Password", draft.password]];
    return (
      <Modal
        isOpen
        onClose={onClose}
        closeOnOverlay={false}
        title="Account created"
        description="Send these details to the person over a private channel. The password can't be shown again."
        footer={
          <>
            <Button variant="outline" icon={copied ? "check" : "content_copy"} onClick={() => copy(details.map(([label, value]) => `${label}: ${value}`).join("\n"))}>{copied ? "Copied" : "Copy sign-in details"}</Button>
            <Button onClick={onClose}>Done</Button>
          </>
        }
      >
        <dl className="flex flex-col gap-3 rounded-lg bg-muted px-4 py-3">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd data-i18n-skip="true" className="mt-0.5 break-all font-mono text-sm">{value}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen
      onClose={() => !saving && onClose()}
      title="Create account"
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="create-account" loading={saving}>Create account</Button>
        </>
      }
    >
      <form id="create-account" onSubmit={submit} className="flex flex-col gap-4">
        <Input label="Username" autoComplete="off" value={draft.username} onChange={set("username")} hint="3 to 32 letters, numbers, dots, underscores or hyphens." autoFocus required />
        <Input label="Email" type="email" autoComplete="off" value={draft.email} onChange={set("email")} required />
        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          value={draft.password}
          onChange={set("password")}
          hint="8 to 128 characters. You can copy it with the username after this step."
          required
        />
        <div className="-mt-1 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => { setDraft((current) => ({ ...current, password: generatePassword() })); setShowPassword(true); }}>Generate password</Button>
          <Button type="button" variant="ghost" size="sm" aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? "Hide password" : "Show password"}</Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Role" value={draft.role} onChange={set("role")} options={[{ value: "user", label: "User" }, { value: "admin", label: "Administrator" }]} />
          <Input label="Starting balance (USD)" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={draft.credit} onChange={set("credit")} />
        </div>
        {draft.role === "admin" ? (
          <p className="text-sm text-muted-foreground">Administrators can see and change every account, provider credential and setting.</p>
        ) : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </form>
    </Modal>
  );
}

CreateAccountModal.propTypes = { onClose: PropTypes.func.isRequired, onCreated: PropTypes.func.isRequired };
