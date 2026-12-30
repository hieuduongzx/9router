import { describe, expect, it } from "vitest";
import { addActivity, createActivity } from "@/lib/db/helpers/requestActivity.js";
import { buildTrafficFlow, flowLayout } from "@/shared/utils/trafficFlow.js";

describe("local request activity", () => {
  it("assigns an hour after applying the browser's offset across the Sunday boundary", () => {
    const activity = createActivity("7d", 420);
    const record = (timestamp, status) => addActivity(activity, { timestamp, status }, true);
    expect(record("2026-12-27T16:59:59.999Z", "ok")).toBe(true);
    expect(record("2026-12-27T17:00:00.000Z", "error_502")).toBe(false);
    record("2026-12-20T17:00:00Z", "rate_limited");
    record("invalid", "success");
    expect(activity.buckets[167]).toEqual({ requests: 1, failed: 0, images: 1 });
    expect(activity.buckets[0]).toEqual({ requests: 2, failed: 2, images: 0 });
    expect(activity.buckets.reduce((sum, cell) => sum + cell.requests, 0)).toBe(3);
    const today = createActivity("today", -210);
    addActivity(today, { timestamp: "2026-12-27T03:29:59Z" }, false);
    expect(today.buckets[23]).toEqual({ requests: 1, failed: 0, images: 0 });
  });

  it.each([["5m", 1, 5], ["15m", 1, 15], ["1h", 5, 12], ["6h", 30, 12], ["12h", 30, 24]])(
    "keeps the ends of a %s rolling window in range", (period, minutes, length) => {
      const start = "2026-12-27T16:37:01.042Z";
      const activity = createActivity(period, 345, start);
      expect(activity.minutes).toBe(minutes);
      expect(activity.buckets).toHaveLength(length);
      for (const delta of [-1, 0, minutes * length * 60000]) {
        addActivity(activity, { timestamp: new Date(Date.parse(start) + delta).toISOString() }, false);
      }
      expect(activity.buckets[0].requests).toBe(1);
      expect(activity.buckets.at(-1).requests).toBe(1);
    },
  );
});

describe("request flow", () => {
  const stats = {
    byApiKey: {
      a: { keyName: "Same", keyId: "key-1", rawModel: "Chat", requests: 9, promptTokens: 2, completionTokens: 7, cost: 0.09 },
      b: { keyName: "Same", keyId: "key-2", rawModel: "Flare", requests: 4, images: 3, cost: 0.04 },
      c: { keyName: "Same", keyId: "key-1", rawModel: "Flare", requests: 1, images: 1, cost: 0.01 },
    },
    byModel: { system: { provider: "supply", providerId: "id-supply", rawModel: "Upstream", requests: 88 } },
  };

  it("uses key ids for account drill-down, and never consults system sources in that scope", () => {
    const all = buildTrafficFlow(stats, false, "requests");
    expect(all.left.map((n) => n.filter)).toEqual([{ keyId: "key-1" }, { keyId: "key-2" }]);
    expect(all.matrix).toEqual([[9, 1], [0, 4]]);
    expect(all.total).toBe(14);
    expect(JSON.stringify(all)).not.toMatch(/supply|Upstream/);
    expect(buildTrafficFlow(stats, false, "cost").total).toBeCloseTo(0.14);
    expect(buildTrafficFlow(stats, false, "tokens").total).toBe(9);
    expect(buildTrafficFlow(stats, false, "images")).toMatchObject({ total: 4, matrix: [[3], [1]] });
    expect(buildTrafficFlow(stats, true, "requests")).toMatchObject({ total: 88, left: [{ label: "supply", filter: { provider: "id-supply" } }] });
  });

  it("keeps the full mass and endpoints when smaller sources and models are grouped", () => {
    const byModel = Array.from({ length: 91 }, (_, i) => ({ provider: "p" + i % 7, rawModel: "m" + i % 13, requests: i + 1 }));
    const data = buildTrafficFlow({ byModel }, true, "requests");
    const { left, right, matrix, total } = data;
    expect(left).toHaveLength(5);
    expect(right).toHaveLength(5);
    expect(left[4].label).toBe("Other");
    expect(total).toBe(91 * 92 / 2);
    const sum = (n, value) => n + value;
    expect(matrix.map((row) => row.reduce(sum, 0))).toEqual(left.map((row) => row.value));
    expect(right.map((_, i) => matrix.map((row) => row[i]).reduce(sum, 0))).toEqual(right.map((row) => row.value));
    const { height, links } = flowLayout(data, 58);
    expect(links).toHaveLength(25);
    for (const { start, end, width } of links) {
      expect(Math.min(start, end) - width / 2).toBeGreaterThanOrEqual(0);
      expect(Math.max(start, end) + width / 2).toBeLessThanOrEqual(height);
    }
    expect(flowLayout(buildTrafficFlow({}, false, "cost"), 58)).toEqual({ height: 0, links: [] });
  });
});
