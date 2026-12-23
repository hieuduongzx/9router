"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import Select from "@/shared/components/Select";
import { notify } from "@/store/notificationStore";
import { createAccount } from "./accountApi";

const EMPTY = { username: "", email: "", password: "", role: "user", credit: "" };

/** Mount only while open, so each new account starts from an empty form. */
export default function CreateAccountModal({ onClose, onCreated }) {
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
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
      await createAccount({
        username: draft.username,
        email: draft.email,
        password: draft.password,
        role: draft.role,
        initialCreditCents: Math.round(credit * 100),
      });
      notify.success("Account created");
      onCreated();
      onClose();
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  };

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
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          value={draft.password}
          onChange={set("password")}
          hint="8 to 128 characters. Send it to the person over a private channel."
          required
        />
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
