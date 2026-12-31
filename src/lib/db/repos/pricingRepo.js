import { getAdapter } from "../driver.js";
import { parseJson, stringifyJson } from "../helpers/jsonCol.js";
import { makeKv } from "../helpers/kvStore.js";
import { discountedPricing, hasOwnRates, readDiscount, withoutDiscount } from "@/shared/utils/discount";

const pricingKv = makeKv("pricing");
const CACHE_TTL_MS = 5000;

let cache = { value: null, expiresAt: 0 };

function invalidate() {
  cache = { value: null, expiresAt: 0 };
}

async function getUserPricing() {
  return await pricingKv.getAll();
}

/** The rate table as administrators edit it: list rates, with any `discount` beside them. */
export async function getPricing() {
  const now = Date.now();
  if (cache.value && cache.expiresAt > now) return cache.value;

  const userPricing = await getUserPricing();
  const { PROVIDER_PRICING } = await import("open-sse/providers/pricing.js");
  const merged = {};

  for (const [provider, models] of Object.entries(PROVIDER_PRICING)) {
    merged[provider] = { ...models };
    if (userPricing[provider]) {
      for (const [model, pricing] of Object.entries(userPricing[provider])) {
        merged[provider][model] = merged[provider][model]
          ? { ...merged[provider][model], ...pricing }
          : pricing;
      }
    }
  }

  for (const [provider, models] of Object.entries(userPricing)) {
    if (!merged[provider]) {
      merged[provider] = { ...models };
    } else {
      for (const [model, pricing] of Object.entries(models)) {
        if (!merged[provider][model]) merged[provider][model] = pricing;
      }
    }
  }

  cache = { value: merged, expiresAt: now + CACHE_TTL_MS };
  return merged;
}

/**
 * Custom price an administrator set for a published route in Dashboard / Models.
 * That UI keys prices by `{virtualProvider, routeName}` while billing only knows
 * the upstream `{connectionId, upstreamModel}`, so the route price has to be
 * looked up from the public model name the client actually requested.
 * @param {string} publicModel model id the client asked for (a route name)
 */
export async function getRoutePricing(publicModel) {
  const routeName = String(publicModel || "").trim();
  if (!routeName || routeName.includes("/")) return null;
  const { getComboByName } = await import("./combosRepo.js");
  const combo = await getComboByName(routeName);
  const owner = String(combo?.modelProvider || "").trim();
  if (!owner) return null;
  const userPricing = await getUserPricing();
  return userPricing[owner.toLowerCase()]?.[routeName] || userPricing[owner]?.[routeName] || null;
}

/**
 * @param {string} provider upstream provider id
 * @param {string} model upstream model id
 * @param {string} [publicModel] route name the client requested, when it came through one
 */
export async function getPricingForModel(provider, model, publicModel = null) {
  if (!model) return null;
  // A route's own price wins over the upstream's — it is what the operator publishes.
  // Note the route name often equals the upstream model name (route `claude-opus-5`
  // → `a6api/claude-opus-5`), so equality must not short-circuit the lookup.
  if (publicModel) {
    const routePricing = await getRoutePricing(publicModel);
    if (hasOwnRates(routePricing)) return discountedPricing(withoutDiscount(routePricing), readDiscount(routePricing));
    if (readDiscount(routePricing)) {
      // Only a discount: it comes off the upstream's list rate, and replaces any discount there.
      const [upstream] = await getModelPricingCatalog([{ provider, model }]);
      return discountedPricing(upstream?.listPricing, readDiscount(routePricing)) || null;
    }
  }
  const [entry] = await getModelPricingCatalog([{ provider, model }]);
  return entry?.pricing || null;
}

/**
 * Resolve many catalog prices with one custom-pricing read. Each result carries
 * the rate that is charged (`pricing`), the same rate before its `discount`
 * (`listPricing`), the default rate and where it comes from, and whether an administrator
 * override is active.
 */
export async function getModelPricingCatalog(models) {
  const entries = Array.isArray(models) ? models : [];
  if (entries.length === 0) return [];

  const userPricing = await getUserPricing();
  const { getPricingForModel: resolveConst, PROVIDER_PRICING, isFreeModel } = await import("open-sse/providers/pricing.js");
  const { getCatalogPricing, getCatalogSyncedAt } = await import("open-sse/providers/catalogOverride.js");
  // A hand-written gateway price and a free namespace stay authoritative; next
  // comes the list price synced daily from models.dev, so a price change upstream
  // needs no code change; the static tables remain the fallback.
  const resolveDefault = (provider, model) => {
    const listed = provider ? PROVIDER_PRICING[provider]?.[model] : null;
    const synced = listed || isFreeModel(model) ? null : getCatalogPricing(provider, model);
    if (synced) return { pricing: synced, source: { from: "models.dev", syncedAt: getCatalogSyncedAt() } };
    const pricing = listed || resolveConst(provider, model);
    return { pricing, source: pricing ? { from: "built-in" } : null };
  };

  return entries.map(({ provider, model }) => {
    if (!model) return { pricing: null, listPricing: null, discount: 0, defaultPricing: null, defaultSource: null, source: "unpriced" };

    const { pricing: defaultPricing, source: defaultSource } = resolveDefault(provider, model);
    const customPricing = provider ? userPricing[provider]?.[model] : null;
    const discount = readDiscount(customPricing);
    // An entry that holds only a discount leaves the default rates in place.
    const custom = hasOwnRates(customPricing);
    const listPricing = custom ? { ...(defaultPricing || {}), ...withoutDiscount(customPricing) } : defaultPricing;

    return {
      pricing: discountedPricing(listPricing, discount),
      listPricing,
      discount,
      defaultPricing,
      defaultSource,
      source: custom ? "custom" : defaultPricing ? "default" : "unpriced",
    };
  });
}

// Atomic merge inside transaction (per-provider read-modify-write)
export async function updatePricing(pricingData) {
  const db = await getAdapter();
  db.transaction(() => {
    for (const [provider, models] of Object.entries(pricingData)) {
      const row = db.get(`SELECT value FROM kv WHERE scope = 'pricing' AND key = ?`, [provider]);
      const current = row ? (parseJson(row.value, {}) || {}) : {};
      const merged = { ...current };
      for (const [model, pricing] of Object.entries(models)) {
        merged[model] = pricing;
      }
      db.run(
        `INSERT INTO kv(scope, key, value) VALUES('pricing', ?, ?) ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value`,
        [provider, stringifyJson(merged)]
      );
    }
  });
  invalidate();
  return await getUserPricing();
}

export async function resetPricing(provider, model) {
  if (!provider) return await getUserPricing();
  const db = await getAdapter();
  db.transaction(() => {
    if (!model) {
      db.run(`DELETE FROM kv WHERE scope = 'pricing' AND key = ?`, [provider]);
      return;
    }
    const row = db.get(`SELECT value FROM kv WHERE scope = 'pricing' AND key = ?`, [provider]);
    const current = row ? (parseJson(row.value, {}) || {}) : {};
    delete current[model];
    if (Object.keys(current).length === 0) {
      db.run(`DELETE FROM kv WHERE scope = 'pricing' AND key = ?`, [provider]);
    } else {
      db.run(
        `INSERT INTO kv(scope, key, value) VALUES('pricing', ?, ?) ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value`,
        [provider, stringifyJson(current)]
      );
    }
  });
  invalidate();
  return await getUserPricing();
}

export async function resetAllPricing() {
  await pricingKv.clear();
  invalidate();
  return {};
}
