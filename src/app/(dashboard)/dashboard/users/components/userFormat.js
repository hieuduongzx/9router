/** Shared formatters for the admin Accounts list and account detail pages. */

const DATE_FORMAT = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

export const NUMBER_FORMAT = new Intl.NumberFormat("en-US");
export const COMPACT_FORMAT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
export const CREDIT_FORMAT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});
const SMALL_COST_FORMAT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/** Spend in cents, except under a cent, where rounding would show $0.00 for real usage. */
export const COST_FORMAT = {
  format: (value) => (value > 0 && value < 0.01 ? SMALL_COST_FORMAT : CREDIT_FORMAT).format(value || 0),
};

export function formatDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : DATE_FORMAT.format(parsed);
}

export function formatDateTime(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : DATE_TIME_FORMAT.format(parsed);
}

export function formatCredit(creditCents = 0) {
  return CREDIT_FORMAT.format((creditCents || 0) / 100);
}

export function formatSignedCredit(creditCents = 0) {
  const amount = CREDIT_FORMAT.format(Math.abs(creditCents || 0) / 100);
  if ((creditCents || 0) > 0) return `+${amount}`;
  if ((creditCents || 0) < 0) return `-${amount}`;
  return amount;
}

/** Whole cents, or null when the text isn't a dollar amount with at most two decimals. */
export function parseCents(text) {
  return /^\d+(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : null;
}

/** A balance under this is worth a warning (cents). */
export const LOW_CREDIT_CENTS = 100;

/**
 * "empty", "low" or "". Only accounts the billing gate charges count:
 * administrators keep working at a zero balance, so flagging them is noise.
 */
export function balanceState(user) {
  if (!user?.isActive || user.role === "admin") return "";
  const cents = user.creditCents || 0;
  if (cents <= 0) return "empty";
  return cents < LOW_CREDIT_CENTS ? "low" : "";
}

/** Keep the first 6 and last 4 characters of an API key readable, mask the rest. */
export function maskKey(fullKey) {
  if (!fullKey || fullKey.length <= 10) return fullKey || "";
  return fullKey.slice(0, 6) + "•".repeat(Math.min(fullKey.length - 10, 10)) + fullKey.slice(-4);
}

export function ledgerLabel(entry) {
  if (entry?.note) return entry.note;
  switch (entry?.type) {
    case "signup_bonus": return "Sign-up credit";
    case "usage": return "API usage charge";
    case "topup": return "Top-up";
    case "deduction": return "Deduction";
    case "set_balance": return "Balance set";
    default: return entry?.type || "Adjustment";
  }
}
