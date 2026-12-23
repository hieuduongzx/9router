"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { SettingGroup, StatusLine } from "./SettingRow";

const EMPTY = { current: "", next: "", confirm: "" };

/** Changes the signed-in administrator's own password. */
export default function PasswordForm({ save, username }) {
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const mismatch = form.confirm !== "" && form.next !== form.confirm;

  const submit = async (event) => {
    event.preventDefault();
    if (form.next !== form.confirm) return;
    setSaving(true);
    setStatus(null);
    try {
      await save({ currentPassword: form.current, newPassword: form.next });
      setForm(EMPTY);
      setStatus({ type: "success", message: "Password changed" });
    } catch (failure) {
      setStatus({ type: "error", message: failure.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingGroup title="Your password">
      <form onSubmit={submit} className="flex max-w-[28rem] flex-col gap-4 px-5 py-5 sm:px-6">
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <Input label="Current password" type="password" autoComplete="current-password" value={form.current} onChange={set("current")} required />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          hint="8 to 128 characters. Common passwords are refused."
          value={form.next}
          onChange={set("next")}
          required
        />
        <Input
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          error={mismatch ? "The two passwords are different." : undefined}
          value={form.confirm}
          onChange={set("confirm")}
          required
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" loading={saving} disabled={!form.current || !form.next || !form.confirm || mismatch}>
            Change password
          </Button>
          <StatusLine status={status} />
        </div>
      </form>
    </SettingGroup>
  );
}

PasswordForm.propTypes = { save: PropTypes.func.isRequired, username: PropTypes.string };
