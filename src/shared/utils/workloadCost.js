/**
 * What a steady workload costs in a 30-day month at one model's published rates.
 * `cachedShare` (0..1) of the input is read from the provider's cache, priced at
 * the cache rate when the model has one and at the input rate when it does not.
 *
 * The balance is debited in whole cents, rounded up for every call (`usdCostToCents`
 * in usersRepo), so a very small call still takes one cent. The estimate has to
 * round the same way or it would promise less than what is charged.
 */
const DAYS = 30;
const rate = (value) => (value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));

export function monthlyCost({ pricing, callsPerDay, inputTokens, outputTokens, cachedShare = 0 }) {
  const input = rate(pricing?.input);
  const output = rate(pricing?.output);
  if (input === null || output === null) return null;
  const cached = rate(pricing?.cached) ?? input;
  const perCallUsd = (inputTokens * ((1 - cachedShare) * input + cachedShare * cached) + outputTokens * output) / 1_000_000;
  if (perCallUsd <= 0) return 0;
  const perCallCents = Math.max(1, Math.ceil(perCallUsd * 100 - 1e-9));
  return (perCallCents * callsPerDay * DAYS) / 100;
}
