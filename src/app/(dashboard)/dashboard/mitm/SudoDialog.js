"use client";

import { useState } from "react";

import { Input, Modal } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";

/** Asks for the system password. It is sent with this one action and not kept in the page. */
export default function SudoDialog({ reason, error, loading, onCancel, onConfirm }) {
  const [password, setPassword] = useState("");

  const submit = (event) => {
    event.preventDefault();
    if (password.trim() && !loading) onConfirm(password);
  };

  return (
    <Modal
      isOpen
      onClose={onCancel}
      title="System password needed"
      description={reason}
      size="sm"
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>Cancel</Button>
          <Button type="submit" form="sudo-form" disabled={!password.trim() || loading}>
            {loading ? "Please wait" : "Continue"}
          </Button>
        </>
      )}
    >
      <form id="sudo-form" onSubmit={submit} className="grid gap-4">
        <Input
          type="password"
          label="Sudo password"
          autoComplete="off"
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </form>
    </Modal>
  );
}
