/**
 * What one call takes from a balance.
 *
 * Balances are kept in whole cents and every call is rounded up, so the money
 * taken is higher than the listed-rate cost stored with the call. Anything shown
 * to an account next to its balance has to use the charge, or the two never add up.
 */

/** Convert USD cost to whole cents, rounding up so tiny usage still bills. */
export function usdCostToCents(costUsd) {
  const n = Number(costUsd);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(1, Math.ceil(n * 100 - 1e-9));
}

/** The charge for a call that cost `costUsd` at listed rates, in USD. */
export const chargedUsd = (costUsd) => usdCostToCents(costUsd) / 100;

/** SQL twin of `chargedUsd`. Written without CEIL, which not every SQLite build has. */
export const CHARGED_USD_SQL = (column) => {
  const cents = `(${column} * 100 - 1e-9)`;
  return `CASE WHEN ${column} > 0
    THEN MAX(1, CAST(${cents} AS INTEGER) + (${cents} > CAST(${cents} AS INTEGER))) / 100.0
    ELSE 0 END`;
};
