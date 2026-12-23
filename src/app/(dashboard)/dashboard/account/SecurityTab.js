"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { fetchJson } from "../components/format";
import FormStatus from "./FormStatus";

const EMPTY = { current: "", next: "", confirm: "" };
const MIN_LENGTH = 8;

export default function SecurityTab({ isSso, username }) {
  const [form, setForm] = useState(EMPTY);
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);

  const field = (name) => ({
    type: "password",
    value: form[name],
    onChange: (event) => setForm((current) => ({ ...current, [name]: event.target.value })),
    required: true,
  });

  let nextError = "";
  if (form.next && form.next.length < MIN_LENGTH) nextError = "Use at least 8 characters.";
  else if (form.next && form.next === form.current) nextError = "Choose a password you are not using now.";
  const confirmError = form.confirm && form.next !== form.confirm ? "This does not match the new password." : "";

  const submit = async (event) => {
    event.preventDefault();
    setStatus(null);
    setChecked(true);
    if (saving || nextError || confirmError) return;
    setSaving(true);
    try {
      await fetchJson("/api/account/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: form.current, newPassword: form.next }),
      });
      setForm(EMPTY);
      setChecked(false);
      setStatus({ type: "success", message: "Password changed. Use the new one next time you sign in." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="password" className="rounded-xl border bg-card p-5 sm:p-6">
      <h2 id="password" className="text-base font-semibold">Password</h2>
      {isSso ? (
        <p className="mt-2 max-w-[60ch] text-sm text-muted-foreground">
          You sign in through your identity provider, so your password is changed there.
        </p>
      ) : (
        <>
          <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">Used to sign in here. Your API keys keep working when you change it.</p>
          <form onSubmit={submit} className="mt-5 flex max-w-xl flex-col gap-5">
            {/* Lets a password manager attach the new password to the right account. */}
            <input type="text" autoComplete="username" value={username} readOnly hidden />
            <Input label="Current password" autoComplete="current-password" {...field("current")} />
            <Input
              label="New password"
              autoComplete="new-password"
              hint="At least 8 characters."
              error={checked ? nextError : ""}
              {...field("next")}
            />
            <Input label="New password again" autoComplete="new-password" error={checked ? confirmError : ""} {...field("confirm")} />
            <FormStatus status={status} />
            <Button type="submit" className="self-start" loading={saving} disabled={!form.current || !form.next || !form.confirm}>
              Change password
            </Button>
          </form>
        </>
      )}
    </section>
  );
}

SecurityTab.propTypes = { isSso: PropTypes.bool.isRequired, username: PropTypes.string };
