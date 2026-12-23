"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import { notify } from "@/store/notificationStore";
import { patchAccount } from "./accountApi";

/** Administrator edit of an account's username and email. */
export default function EditIdentityModal({ user, onClose, onUpdated }) {
  const [username, setUsername] = useState(user.username || "");
  const [email, setEmail] = useState(user.email || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dirty = username !== (user.username || "") || email !== (user.email || "");

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      onUpdated(await patchAccount(user.id, { username, email }));
      notify.success("Account updated");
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
      title="Edit username and email"
      description="People sign in with either one, so a change here changes how they sign in."
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-identity" disabled={!dirty} loading={saving}>Save changes</Button>
        </>
      }
    >
      <form id="edit-identity" onSubmit={submit} className="flex flex-col gap-4">
        <Input label="Username" autoComplete="off" value={username} onChange={(event) => setUsername(event.target.value)} hint="3 to 32 letters, numbers, dots, underscores or hyphens." autoFocus required />
        <Input label="Email" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} required />
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </form>
    </Modal>
  );
}

EditIdentityModal.propTypes = { user: PropTypes.object.isRequired, onClose: PropTypes.func.isRequired, onUpdated: PropTypes.func.isRequired };
