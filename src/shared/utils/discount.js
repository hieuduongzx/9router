/**
 * Percentage discounts on model rates. The rates an administrator sets stay the
 * list price; what a call costs is worked out from them, never stored.
 */

/** The discount as a number above 0 and up to 100, or 0 when there is none. */
export function readDiscount(pricing) {
  const value = Number(pricing?.discount);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 100) : 0;
}

/** True when an entry holds rates of its own, not only a discount on the default ones. */
export function hasOwnRates(pricing) {
  return Boolean(pricing) && Object.entries(pricing).some(([field, value]) => field !== "discount" && value != null);
}

export function withoutDiscount(pricing) {
  if (!pricing) return pricing;
  const { discount: _discount, ...rates } = pricing;
  return rates;
}

/** Every rate less `percent`, long-context rates included. Token thresholds are not prices. */
export function discountedPricing(pricing, percent) {
  if (!pricing || !percent) return pricing;
  const scale = (rates) =>
    Object.fromEntries(
      Object.entries(rates).map(([field, value]) => {
        if (field === "long_context" && value) return [field, scale(value)];
        if (field === "threshold" || typeof value !== "number") return [field, value];
        // Trims binary leftovers such as 5.6000000000000005.
        return [field, Number(((value * (100 - percent)) / 100).toPrecision(12))];
      }),
    );
  return scale(pricing);
}
