"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

export const RATE_FIELDS = [
  { id: "input", label: "Input", required: true },
  { id: "output", label: "Output", required: true },
  { id: "cached", label: "Cached input", fallback: "input" },
  { id: "reasoning", label: "Reasoning", fallback: "output" },
  { id: "cache_creation", label: "Cache write", fallback: "input" },
];

/** "$2.50", "$0.075", or an em dash when no rate is stored. */
export function formatRateValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return `$${number.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
}

function toDraft(rates) {
  return Object.fromEntries(RATE_FIELDS.map(({ id }) => [id, rates?.[id] === undefined || rates?.[id] === null ? "" : String(rates[id])]));
}

/**
 * Edits the rates of one model, or adds a model when `row` has none.
 * `onSave(provider, model, rates)` should throw to keep the dialog open.
 * Mount it only while open so every row starts from its own numbers.
 */
export default function PricingModal({ row, onClose, onSave }) {
  const adding = !row?.model;
  const [provider, setProvider] = useState(row?.provider || "");
  const [model, setModel] = useState(row?.model || "");
  const [draft, setDraft] = useState(() => toDraft(row?.rates));
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    const rates = {};
    if (!provider.trim()) nextErrors.provider = "Enter a provider ID.";
    if (!model.trim()) nextErrors.model = "Enter a model ID.";
    for (const { id, required } of RATE_FIELDS) {
      const raw = draft[id].trim();
      if (raw === "") {
        if (required) nextErrors[id] = "Enter a rate. Use 0 for free.";
        continue;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) nextErrors[id] = "Enter 0 or more.";
      else rates[id] = value;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setFailure("");
    try {
      await onSave(provider.trim(), model.trim(), rates);
      onClose();
    } catch (reason) {
      setFailure(reason.message || "The rates were not saved");
      setSaving(false);
    }
  };

  const hintFor = ({ id, fallback }) => {
    const base = row?.defaults?.[id];
    if (base !== undefined) return `Default ${formatRateValue(base)}`;
    return fallback ? `Empty or 0 charges the ${fallback} rate` : undefined;
  };

  return (
    <Modal
      isOpen
      onClose={() => !saving && onClose()}
      title={adding ? "Add a rate" : row.model}
      description="US dollars per million tokens."
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="pricing-form" loading={saving}>Save rates</Button>
        </>
      }
    >
      <form id="pricing-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {adding ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Provider ID" placeholder="openai" inputClassName="font-mono" value={provider} onChange={(event) => setProvider(event.target.value)} error={errors.provider} autoFocus />
            <Input label="Model ID" placeholder="gpt-5.4" inputClassName="font-mono" value={model} onChange={(event) => setModel(event.target.value)} error={errors.model} />
          </div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {RATE_FIELDS.map((field) => (
            <Input
              key={field.id}
              label={field.label}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={draft[field.id]}
              onChange={(event) => setDraft((current) => ({ ...current, [field.id]: event.target.value }))}
              error={errors[field.id]}
              hint={hintFor(field)}
              autoFocus={!adding && field.id === "input"}
            />
          ))}
        </div>
        {row?.longContext ? (
          <p className="text-sm text-muted-foreground">
            Requests over {Number(row.longContext.threshold).toLocaleString("en-US")} input tokens use this model&apos;s separate long-context rates, which can&apos;t be edited here.
          </p>
        ) : null}
        {failure ? <p role="alert" className="text-sm text-destructive">{failure}</p> : null}
      </form>
    </Modal>
  );
}

PricingModal.propTypes = {
  row: PropTypes.shape({
    provider: PropTypes.string,
    model: PropTypes.string,
    rates: PropTypes.object,
    defaults: PropTypes.object,
    longContext: PropTypes.object,
  }),
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};
