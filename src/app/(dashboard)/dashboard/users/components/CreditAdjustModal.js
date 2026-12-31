"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { v4 as uuid } from "uuid";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { notify } from "@/store/notificationStore";
import { adjustCredit, patchAccount } from "./accountApi";
import { formatCredit, formatSignedCredit, parseCents } from "./userFormat";

const MODES = [
  { value: "add", label: "Add" },
  { value: "deduct", label: "Deduct" },
  { value: "set", label: "Set exact" },
];
const SUBMIT = { add: "Add credit", deduct: "Deduct credit", set: "Set balance" };

/** Adds, deducts or replaces one account's balance. Mount only while open. */
export default function CreditAdjustModal({ user, onClose, onUpdated, initialMode = "add" }) {
  const [mode, setMode] = useState(initialMode);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Kept for every attempt, so a retry after a lost answer cannot change the balance twice.
  const [attempt, setAttempt] = useState(() => uuid());

  const balance = user.creditCents || 0;
  const cents = parseCents(amount);
  const valid = cents !== null && (mode === "set" || cents > 0);
  const next = !valid ? null : mode === "set" ? cents : mode === "add" ? balance + cents : balance - cents;
  const tooMuch = next !== null && next < 0;

  const submit = async (event) => {
    event.preventDefault();
    if (!valid) {
      setError(mode === "set" ? "Enter 0 or more, with at most two decimals." : "Enter more than 0, with at most two decimals.");
      return;
    }
    if (tooMuch) return;
    setSaving(true);
    setError("");
    try {
      const text = note.trim();
      if (mode === "set") {
        onUpdated(await patchAccount(user.id, { creditBalanceCents: cents, ...(text ? { note: text } : {}) }));
      } else {
        const change = mode === "add" ? cents : -cents;
        const { user: updated, alreadyAppliedCents } = await adjustCredit(user.id, { cents: change, note: text, idempotencyKey: attempt });
        onUpdated(updated);
        if (alreadyAppliedCents !== undefined && alreadyAppliedCents !== change) {
          // The first attempt did arrive, and the amount was edited before this one.
          setAttempt(uuid());
          setAmount("");
          setError(`Your earlier attempt went through: ${formatSignedCredit(alreadyAppliedCents)}. Enter only what is still missing.`);
          setSaving(false);
          return;
        }
      }
      notify.success("Balance updated");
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
      title="Adjust balance"
      description={user.username}
      footer={
        <>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="adjust-balance" loading={saving} disabled={!valid || tooMuch}>{SUBMIT[mode]}</Button>
        </>
      }
    >
      <form id="adjust-balance" onSubmit={submit} className="flex flex-col gap-4">
        <SegmentedControl ariaLabel="Kind of change" options={MODES} value={mode} onChange={(value) => { setMode(value); setError(""); }} size="lg" className="self-start" />
        <Input
          label={mode === "set" ? "New balance (USD)" : "Amount (USD)"}
          type="number"
          min="0"
          max="1000000"
          step="0.01"
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          onChange={(event) => { setAmount(event.target.value); setError(""); }}
          error={tooMuch ? `The balance is only ${formatCredit(balance)}.` : error || undefined}
          autoFocus
        />
        <Input label="Note" maxLength={200} placeholder="Optional, shown in the credit history" value={note} onChange={(event) => setNote(event.target.value)} />
        <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted px-4 py-3">
          <div>
            <dt className="text-sm text-muted-foreground">Balance now</dt>
            <dd className="mt-0.5 text-lg font-semibold">{formatCredit(balance)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">After this change</dt>
            <dd className="mt-0.5 text-lg font-semibold">{next === null || tooMuch ? "—" : formatCredit(next)}</dd>
          </div>
        </dl>
      </form>
    </Modal>
  );
}

CreditAdjustModal.propTypes = {
  user: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
  onUpdated: PropTypes.func.isRequired,
  initialMode: PropTypes.oneOf(["add", "deduct", "set"]),
};
