// A percentage discount on a published route: billed, listed, and kept apart from the
// list rates so it can be changed or removed without retyping them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { discountedPricing, hasOwnRates, readDiscount } from "@/shared/utils/discount";
import { parseDraft } from "@/shared/utils/modelPricing";

vi.mock("@/lib/auth/pricingAccess", () => ({ canEditPricing: async () => true }));

const originalDataDir = process.env.DATA_DIR;
const TOKENS = { prompt_tokens: 100_000, completion_tokens: 10_000 };
let tempDir;
let db;
let adapter;
let cost;

const patch = async (body) => {
  const { PATCH } = await import("@/app/api/pricing/route.js");
  return PATCH(new Request("http://localhost/api/pricing", { method: "PATCH", body: JSON.stringify(body) }));
};
const routeNamed = async (name) => {
  const { GET } = await import("@/app/api/combos/route.js");
  const { combos } = await (await GET(new Request("http://localhost/api/combos"))).json();
  return combos.find((combo) => combo.name === name);
};

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-route-discount-"));
  process.env.DATA_DIR = tempDir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
  adapter = await (await import("@/lib/db/driver.js")).getAdapter();
  ({ calculateRequestCost: cost } = await import("@/lib/db/repos/usageRepo.js"));
  await db.createCombo({ name: "sale", models: ["codex/gpt-6.3-astra"], modelProvider: "OpenAI" });
  await db.createCombo({ name: "gpt-4o-mini", models: ["openai/gpt-4o-mini"], modelProvider: "openai" });
});

afterAll(() => {
  adapter?.close?.();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
});

describe("discount helpers", () => {
  it("takes the percentage off every rate, long-context rates included, but not the threshold", () => {
    expect(discountedPricing({ input: 8, output: 40, cached: 0.4, long_context: { threshold: 272000, input: 16 } }, 30)).toEqual({
      input: 5.6, output: 28, cached: 0.28, long_context: { threshold: 272000, input: 11.2 },
    });
    expect(discountedPricing({ input: 8 }, 100)).toEqual({ input: 0 });
    expect(discountedPricing(null, 20)).toBeNull();
  });

  it("ignores a discount that makes no sense", () => {
    expect([undefined, -5, 0, "x"].map((discount) => readDiscount({ discount }))).toEqual([0, 0, 0, 0]);
    expect(readDiscount({ discount: 150 })).toBe(100);
    expect(hasOwnRates({ discount: 20 })).toBe(false);
    expect(hasOwnRates({ input: 0, discount: 20 })).toBe(true);
  });

  it("leaves rates the API refuses out of an edited rate", () => {
    const rates = parseDraft({ input: "7" }, { basePricing: { input: 8, output: 40, long_context: { threshold: 1 } } });
    expect(rates).toEqual({ input: 7, output: 40, cached: 0, reasoning: 0, cache_creation: 0 });
  });
});

describe("route discount", () => {
  it("bills a route with its own rates at the reduced price and keeps the list price", async () => {
    expect((await patch({ openai: { sale: { input: 8, output: 40, discount: 25 } } })).status).toBe(200);
    expect(await cost("codex", "gpt-6.3-astra", TOKENS, "sale")).toBeCloseTo((0.8 + 0.4) * 0.75, 9);

    const route = await routeNamed("sale");
    expect(route).toMatchObject({ discount: 25, pricingSource: "custom", pricing: { input: 6, output: 30 }, listPricing: { input: 8, output: 40 } });
    expect(route.listPricing).not.toHaveProperty("discount");
  });

  it("with no rates of its own, comes off what the upstream would cost, long prompts included", async () => {
    await db.resetPricing("openai", "sale");
    const long = { prompt_tokens: 300_000, completion_tokens: 1_000 };
    const full = [await cost("codex", "gpt-6.3-astra", TOKENS, "sale"), await cost("codex", "gpt-6.3-astra", long, "sale")];
    expect(full[0]).toBeGreaterThan(0);

    await patch({ openai: { sale: { discount: 20 } } });
    expect(await cost("codex", "gpt-6.3-astra", TOKENS, "sale")).toBeCloseTo(full[0] * 0.8, 9);
    expect(await cost("codex", "gpt-6.3-astra", long, "sale")).toBeCloseTo(full[1] * 0.8, 9);
    expect(await routeNamed("sale")).toMatchObject({ discount: 20, pricingSource: "default" });
    // Calls that don't come through the route pay the full rate.
    expect(await cost("codex", "gpt-6.3-astra", TOKENS, null)).toBeCloseTo(full[0], 9);
  });

  it("says which model and price list the standard rate comes from", async () => {
    expect((await routeNamed("sale")).defaultSource).toEqual({ from: "built-in", model: "codex/gpt-6.3-astra" });
  });

  it("is taken once when the route and its upstream share a pricing key", async () => {
    const full = await cost("openai", "gpt-4o-mini", TOKENS, "gpt-4o-mini");
    await patch({ openai: { "gpt-4o-mini": { discount: 50 } } });
    expect(await cost("openai", "gpt-4o-mini", TOKENS, "gpt-4o-mini")).toBeCloseTo(full * 0.5, 9);
  });

  it("lists the price before and after the discount in the public catalog", async () => {
    const combo = await db.getComboByName("gpt-4o-mini");
    await db.addPublishedModel(combo.id);
    const { GET } = await import("@/app/api/catalog/models/route.js");
    const { models } = await (await GET(new Request("http://localhost/api/catalog/models"))).json();
    const model = models.find((item) => item.id === "gpt-4o-mini");
    expect(model.discount).toBe(50);
    expect(model.pricing.input).toBeCloseTo(model.listPricing.input / 2, 9);
  });

  it("refuses a discount outside 0 to 100", async () => {
    for (const discount of [101, -1, "20"]) {
      expect((await patch({ openai: { sale: { discount } } })).status).toBe(400);
    }
  });
});
