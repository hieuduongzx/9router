/** Formatting for published model rates (USD per million tokens). */

const RATE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const COMPACT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatRate(value) {
  const number = toNumber(value);
  if (number === null) return "Not set";
  return number === 0 ? "Free" : `$${RATE.format(number)}`;
}

export function formatContext(value) {
  const number = toNumber(value);
  return number > 0 ? COMPACT.format(number) : "Not listed";
}

/** How many tokens a balance buys at a per-million rate, or a word when that isn't a number. */
export function tokensForBalance(balanceUsd, ratePerMillion) {
  const rate = toNumber(ratePerMillion);
  if (rate === null) return "Not set";
  if (rate === 0) return "No charge";
  return COMPACT.format((balanceUsd / rate) * 1_000_000);
}
