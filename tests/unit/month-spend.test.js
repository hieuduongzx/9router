import { describe, expect, it } from "vitest";

import { buildMonthSpend } from "@/shared/utils/monthSpend.js";
import { monthlyCost } from "@/shared/utils/workloadCost.js";
import { usdCostToCents } from "@/lib/db/repos/usersRepo.js";

/** Daily points ending on `end`, labelled the way /api/usage/chart does. */
function pointsUntil(end, count, cost) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (count - 1 - index));
    return { label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }), cost: cost(date) };
  });
}

describe("buildMonthSpend", () => {
  it("adds up this month and extends it at the pace of the last full week", () => {
    const now = new Date(2026, 11, 24, 12);
    const month = buildMonthSpend(pointsUntil(now, 60, (date) => (date.getMonth() === 11 ? 1 : 2)), now);
    expect(month).toMatchObject({ day: 24, days: 31, month: "Dec", spent: 24, perDay: 1, forecast: 31, previousTotal: 60 });
    expect(month.rows).toHaveLength(31);
    expect(month.rows[23]).toMatchObject({ actual: 24, forecast: 24 });
    expect(month.rows[24]).toMatchObject({ actual: null, forecast: 25 });
    expect(month.rows[30]).toMatchObject({ forecast: 31, previous: null });
  });

  it("leaves today out of the pace, because the day is not over", () => {
    const now = new Date(2026, 5, 10, 1);
    const month = buildMonthSpend(pointsUntil(now, 60, (date) => (date.getDate() === 10 && date.getMonth() === 5 ? 0 : 3)), now);
    expect(month.perDay).toBe(3);
  });

  it("omits last month when its first days are missing", () => {
    const now = new Date(2026, 11, 24, 12);
    expect(buildMonthSpend(pointsUntil(now, 40, () => 1), now).previousTotal).toBeNull();
  });

  it("follows the server's day around New Year", () => {
    const month = buildMonthSpend(pointsUntil(new Date(2027, 0, 1), 60, () => 1), new Date(2026, 11, 31, 20));
    expect(month).toMatchObject({ day: 1, days: 31, month: "Jan", spent: 1, previousTotal: 31 });
  });

  it("has nothing to say without readable points", () => {
    expect(buildMonthSpend([])).toBeNull();
    expect(buildMonthSpend(null)).toBeNull();
    expect(buildMonthSpend([{ label: "13:00x", cost: 1 }])).toBeNull();
  });
});

describe("monthlyCost", () => {
  const load = { callsPerDay: 10, inputTokens: 100_000, outputTokens: 10_000 };

  it("prices input, output and cached input at the published rates", () => {
    expect(monthlyCost({ ...load, pricing: { input: 3, output: 15, cached: 0.3 } })).toBeCloseTo(135);
    expect(monthlyCost({ ...load, cachedShare: 0.5, pricing: { input: 3, output: 15, cached: 0.3 } })).toBeCloseTo(96);
    expect(monthlyCost({ ...load, cachedShare: 0.5, pricing: { input: 3, output: 15 } })).toBeCloseTo(135);
  });

  it("rounds each call the way the balance is debited", () => {
    const pricing = { input: 0.28, output: 0.42 };
    const perCall = (1500 * 0.28 + 400 * 0.42) / 1e6;
    expect(monthlyCost({ pricing, callsPerDay: 1, inputTokens: 1500, outputTokens: 400 })).toBeCloseTo((usdCostToCents(perCall) * 30) / 100);
    expect(monthlyCost({ pricing: { input: 0, output: 0 }, callsPerDay: 1, inputTokens: 1500, outputTokens: 400 })).toBe(0);
  });

  it("does not guess a missing price", () => {
    expect(monthlyCost({ ...load, pricing: { input: 3 } })).toBeNull();
    expect(monthlyCost({ ...load, pricing: null })).toBeNull();
  });
});
