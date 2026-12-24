/**
 * Two thresholds an account can set for itself. They only change what the
 * dashboard shows; a hard stop is a limit on a key. `null` means off.
 */
export const DEFAULT_SPEND_ALERTS = { lowBalanceCents: 200, monthlyBudgetCents: null };

const MAX_CENTS = 100_000_000;
const FIELDS = { lowBalanceCents: "low balance", monthlyBudgetCents: "monthly budget" };

const isAmount = (value) => value === null || (Number.isSafeInteger(value) && value > 0 && value <= MAX_CENTS);

/** Stored value to a complete one; anything unreadable falls back to the default. */
export function normalizeSpendAlerts(raw) {
  const result = { ...DEFAULT_SPEND_ALERTS };
  for (const field of Object.keys(FIELDS)) {
    if (raw && raw[field] !== undefined && isAmount(raw[field])) result[field] = raw[field];
  }
  return result;
}

export function validateSpendAlerts(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Send the alerts as an object" };
  const value = {};
  for (const [field, label] of Object.entries(FIELDS)) {
    if (!isAmount(body[field])) return { ok: false, error: `Enter a ${label} between $0.01 and $1,000,000, or leave it empty` };
    value[field] = body[field];
  }
  return { ok: true, value };
}

/** "empty" and "low" are about the balance, "over" about the monthly budget. */
export function spendState({ balanceCents, alerts, isAdmin }) {
  if (!alerts) return null;
  const overBudget = alerts.monthlyBudgetCents !== null && Number.isFinite(alerts.monthSpendUsd)
    && alerts.monthSpendUsd * 100 >= alerts.monthlyBudgetCents;
  let balance = "ok";
  // Administrator keys keep working at zero, so an empty balance is no alarm there.
  if (Number.isFinite(balanceCents) && !isAdmin) {
    if (balanceCents <= 0) balance = "empty";
    else if (alerts.lowBalanceCents !== null && balanceCents < alerts.lowBalanceCents) balance = "low";
  }
  return { balance, overBudget };
}
