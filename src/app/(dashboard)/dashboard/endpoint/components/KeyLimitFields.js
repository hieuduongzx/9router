"use client";

// Usage limit (USD or tokens per reset period) and expiry fields for the key
// editor. Form state is kept as strings; the helpers below convert it to and
// from the API shape ({ limit, expiresAt }).
import PropTypes from "prop-types";
import { Input, Select, SegmentedControl } from "@/shared/components";
import {
  KEY_LIMIT_RESETS,
  KEY_LIMIT_DEFAULT_RESET,
  KEY_LIMIT_MAX,
  KEY_EXPIRY_PRESETS,
} from "@/shared/constants/apiKeys.js";
import { formatLimitAmount } from "@/shared/utils/keyLimits.js";

const NO_LIMIT = "none";
const MODE_OPTIONS = [
  { value: NO_LIMIT, label: "No limit" },
  { value: "usd", label: "US dollars" },
  { value: "tokens", label: "Tokens" },
];
// "Never" alone reads (and translates) as "not yet", so say what never happens.
const RESET_OPTIONS = KEY_LIMIT_RESETS.map(({ value, label }) => ({ value, label: value === "never" ? "No reset" : label }));
const EXPIRY_OPTIONS = KEY_EXPIRY_PRESETS.map(({ value, label }) => ({ value, label: value === "never" ? "No expiry" : label }));

const pad = (n) => String(n).padStart(2, "0");
const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function limitFormFromKey(key) {
  const expires = key?.expiresAt ? new Date(key.expiresAt) : null;
  return {
    // Anything that isn't tokens is counted in dollars, as `usageForLimit` does.
    mode: !key?.limit ? NO_LIMIT : key.limit.type === "tokens" ? "tokens" : "usd",
    amount: key?.limit ? String(key.limit.value) : "",
    reset: key?.limit?.reset || KEY_LIMIT_DEFAULT_RESET,
    expiry: expires ? "custom" : "never",
    customDate: expires ? toDateInput(expires) : "",
    originalExpiresAt: key?.expiresAt || null,
  };
}

// Custom date = usable through the end of that local day.
function expiryDate(form) {
  const preset = KEY_EXPIRY_PRESETS.find((p) => p.value === form.expiry);
  if (preset?.days) return new Date(Date.now() + preset.days * 86400000);
  if (form.expiry !== "custom" || !form.customDate) return null;
  const original = form.originalExpiresAt ? new Date(form.originalExpiresAt) : null;
  if (original && toDateInput(original) === form.customDate) return original;
  const [y, m, d] = form.customDate.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

export function limitFormError(form) {
  if (form.mode !== NO_LIMIT) {
    const n = Number(form.amount);
    if (form.amount === "" || !Number.isFinite(n) || n <= 0) return "Enter a limit greater than 0.";
    if (form.mode === "tokens" && !Number.isInteger(n)) return "Token limit must be a whole number.";
    if (n > KEY_LIMIT_MAX[form.mode]) return `Limit must be at most ${formatLimitAmount(form.mode, KEY_LIMIT_MAX[form.mode])}.`;
  }
  if (form.expiry === "custom") {
    if (!form.customDate) return "Pick an expiry date.";
    const isOriginal = form.originalExpiresAt && toDateInput(new Date(form.originalExpiresAt)) === form.customDate;
    if (!isOriginal && expiryDate(form) <= new Date()) return "Expiry date must be in the future.";
  }
  return null;
}

export function limitPayloadFromForm(form) {
  const expires = expiryDate(form);
  return {
    limit: form.mode === NO_LIMIT ? null : { type: form.mode, value: Number(form.amount), reset: form.reset },
    expiresAt: expires ? expires.toISOString() : null,
  };
}

export default function KeyLimitFields({ value, onChange, idPrefix }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const hasLimit = value.mode !== NO_LIMIT;
  const custom = value.expiry === "custom";
  const expires = custom ? null : expiryDate(value);

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Usage limit</span>
          <SegmentedControl
            ariaLabel="Usage limit type"
            options={MODE_OPTIONS}
            value={value.mode}
            onChange={(mode) => set({ mode, amount: mode === value.mode ? value.amount : "" })}
          />
        </div>
        {hasLimit ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Input
                id={`${idPrefix}-limit-amount`}
                label={value.mode === "usd" ? "Amount (USD)" : "Amount (tokens)"}
                type="number"
                inputMode={value.mode === "usd" ? "decimal" : "numeric"}
                min="0"
                step={value.mode === "usd" ? "any" : "1"}
                placeholder={value.mode === "usd" ? "10.00" : "1000000"}
                value={value.amount}
                onChange={(event) => set({ amount: event.target.value })}
              />
              <Select
                id={`${idPrefix}-limit-reset`}
                label="Starts over"
                options={RESET_OPTIONS}
                value={value.reset}
                onChange={(event) => set({ reset: event.target.value })}
              />
            </div>
            <p className="text-sm text-muted-foreground">At the limit, calls with this key are refused until the count starts over.</p>
            {value.mode === "usd" ? (
              <p className="text-sm text-muted-foreground">Counted at listed rates, before each call is rounded up to the cent.</p>
            ) : null}
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <div className={custom ? "grid grid-cols-2 gap-3" : undefined}>
          <Select
            id={`${idPrefix}-expiry`}
            label="Expires"
            options={EXPIRY_OPTIONS}
            value={value.expiry}
            onChange={(event) => set({ expiry: event.target.value })}
          />
          {custom ? (
            <Input
              id={`${idPrefix}-expiry-date`}
              label="Last day"
              type="date"
              min={toDateInput(new Date())}
              value={value.customDate}
              onChange={(event) => set({ customDate: event.target.value })}
            />
          ) : null}
        </div>
        {expires ? (
          <p className="text-sm text-muted-foreground">
            <span>Stops working on</span> <span>{fmtDate(expires)}</span>
          </p>
        ) : null}
      </div>
    </>
  );
}

KeyLimitFields.propTypes = {
  value: PropTypes.shape({
    mode: PropTypes.string.isRequired,
    amount: PropTypes.string.isRequired,
    reset: PropTypes.string.isRequired,
    expiry: PropTypes.string.isRequired,
    customDate: PropTypes.string.isRequired,
    originalExpiresAt: PropTypes.string,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  idPrefix: PropTypes.string.isRequired,
};
