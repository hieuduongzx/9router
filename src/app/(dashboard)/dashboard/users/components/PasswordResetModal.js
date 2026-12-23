"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { notify } from "@/store/notificationStore";
import { resetPassword } from "./accountApi";
import { Checkbox } from "@/shared/components/ui/checkbox";

const MODES = [
  { value: "generate", label: "Generate one" },
  { value: "manual", label: "Type one" },
];

/**
 * Administrator password reset. A generated password is shown exactly once;
 * the stored hash can never be read back.
 */
export default function PasswordResetModal({ user, onClose, onUpdated }) {
  const [mode, setMode] = useState("generate");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [temporary, setTemporary] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const { copied, copy } = useCopyToClipboard();

  const submit = async (event) => {
    event.preventDefault();
    if (mode === "manual" && (password.length < 8 || password.length > 128)) {
      setError("Use 8 to 128 characters.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = await resetPassword(user.id, mode === "manual" ? password : "");
      if (data.user) onUpdated?.(data.user);
      if (data.temporaryPassword) {
        setTemporary(data.temporaryPassword);
        setPassword("");
        setSaving(false);
        return;
      }
      notify.success("Password reset");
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
      closeOnOverlay={!temporary}
      title={temporary ? "Temporary password" : "Reset password"}
      description={user.username}
      footer={
        temporary ? (
          <Button type="button" onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="submit" form="reset-password" loading={saving} disabled={mode === "manual" && !password}>Reset password</Button>
          </>
        )
      }
    >
      {temporary ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">Copy it now. It is shown only once, and it has to be changed at the next sign-in.</p>
          <div className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3">
            <code className="min-w-0 flex-1 break-all font-mono text-sm">{temporary}</code>
            <Button type="button" variant="outline" size="sm" icon={copied === "temp" ? "check" : "content_copy"} onClick={() => copy(temporary, "temp")}>
              {copied === "temp" ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      ) : (
        <form id="reset-password" onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">The current password stops working. The account has to choose a new one at the next sign-in.</p>
          <SegmentedControl ariaLabel="New password" options={MODES} value={mode} onChange={(value) => { setMode(value); setError(""); }} size="lg" className="self-start" />
          {mode === "manual" ? (
            <div className="flex flex-col gap-2">
              <Input
                label="New password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                hint="8 to 128 characters."
                value={password}
                onChange={(event) => { setPassword(event.target.value); setError(""); }}
                error={error || undefined}
                autoFocus
              />
              <label className="flex items-center gap-2 self-start text-sm">
                <Checkbox checked={showPassword} onCheckedChange={(value) => setShowPassword(value === true)} />
                Show password
              </label>
            </div>
          ) : error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </form>
      )}
    </Modal>
  );
}

PasswordResetModal.propTypes = { user: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired, onUpdated: PropTypes.func };
