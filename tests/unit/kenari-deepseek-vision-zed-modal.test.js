/**
 * Tests for two independent frontend/capabilities fixes:
 *
 * #4293 — deepseek-v4-1-flash (hyphen) has vision=false
 *   Kenari exposes the model under the ID "deepseek-v4-1-flash" (dash instead
 *   of dot).  The capabilities table only had "deepseek-v4.1-flash" (dot), so
 *   the hyphenated variant fell through to the generic *deepseek* pattern which
 *   has vision:false.  Fix: add "deepseek-v4-1-flash" as an alias with the same
 *   vision:true entry.
 *
 * #4244 — Zed missing from SelectModelModal LIVE_CATALOG_PROVIDERS
 *   The hardcoded list ["cursor","cline","clinepass"] omitted "zed", so the
 *   Zed provider card was never fetched and never shown in the Combo picker.
 *   Fix: add "zed" to the list (and wire up the corresponding state/hook/ternary).
 */

import { describe, it, expect } from "vitest";
import { getCapabilitiesForModel } from "../../open-sse/providers/capabilities.js";

// ── #4293 deepseek-v4-1-flash vision capability ───────────────────────────

describe("deepseek-v4-1-flash capabilities (#4293)", () => {
  it("reports vision:true for the hyphenated deepseek-v4-1-flash id (Kenari variant)", () => {
    // Any provider that uses the hyphenated id should get vision:true
    const caps = getCapabilitiesForModel("kenari", "deepseek-v4-1-flash");
    expect(caps.vision).toBe(true);
  });

  it("still reports vision:true for the dotted deepseek-v4.1-flash id", () => {
    const caps = getCapabilitiesForModel("ollama", "deepseek-v4.1-flash");
    expect(caps.vision).toBe(true);
  });

  it("still reports reasoning:true for deepseek-v4-1-flash", () => {
    const caps = getCapabilitiesForModel("kenari", "deepseek-v4-1-flash");
    expect(caps.reasoning).toBe(true);
  });

  it("reports the correct contextWindow (1M) for deepseek-v4-1-flash", () => {
    const caps = getCapabilitiesForModel("kenari", "deepseek-v4-1-flash");
    expect(caps.contextWindow).toBe(1000000);
  });
});

// ── #4244 LIVE_CATALOG_PROVIDERS includes zed ────────────────────────────
// ModelSelectModal.js is JSX so we cannot import it in Vitest without a
// JSX transform.  Read the source text and verify the constant definition
// directly — this is reliable and does not require a full React setup.

import { LIVE_CATALOG_PROVIDERS, buildModelGroups } from "@/shared/utils/selectableModels.js";

// #4244 added zed to the live-catalog list. The model picker, the CLI tool cards and
// /api/providers share this one list and the grouping below it.
describe("LIVE_CATALOG_PROVIDERS includes zed (#4244)", () => {
  it("includes zed in LIVE_CATALOG_PROVIDERS", () => {
    expect(LIVE_CATALOG_PROVIDERS).toContain("zed");
  });

  it("still includes cursor, cline, clinepass", () => {
    expect(LIVE_CATALOG_PROVIDERS).toEqual(expect.arrayContaining(["cursor", "cline", "clinepass"]));
  });

  it("offers the models Zed reports", () => {
    const connections = [{ provider: "zed", isActive: true }];
    const groups = buildModelGroups({ connections, liveModels: { zed: [{ id: "zed-live-model", name: "Live" }] } });
    expect(groups.zed.models.map((model) => model.id)).toContain("zed-live-model");
  });
});
