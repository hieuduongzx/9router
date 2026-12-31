import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The statistics drawer of the admin overview: every figure must match the ranking row
// that opened it, nobody but an administrator may read it, and it never carries a key.

const mocks = vi.hoisted(() => ({ getDashboardAccount: vi.fn() }));
vi.mock("next/server", () => ({
  NextResponse: { json: (body, init = {}) => ({ body, status: init.status || 200 }) },
}));
vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAccount: mocks.getDashboardAccount }));

const NODE_ID = "openai-compatible-chat-08a74a5e-d5cf-442d-89d3-44eaa6f5ac63";
const DELETED_KEY = "sk-deleted-secret-value-9f3c";
const PERIODS = ["1h", "24h", "7d", "30d", "today", "all"];
const HOUR = 3600_000;
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();

const originalDataDir = process.env.DATA_DIR;
let tempDir;
let db;
let adapter;
let GET;
let alice;
let aliceKey;
let bobKey;

function insertUsage({ ago, model = "claude-sonnet", provider = "claude", apiKey = null, status = "ok", cost = 0.5, prompt = 100, completion = 50, tokens }) {
  adapter.run(
    `INSERT INTO usageHistory (timestamp, provider, model, apiKey, promptTokens, completionTokens, cost, status, tokens)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [iso(ago), provider, model, apiKey, prompt, completion, cost, status,
      JSON.stringify(tokens ?? { prompt_tokens: prompt, completion_tokens: completion, cached_tokens: 10 })],
  );
}

let detailSeq = 0;
function insertDetail({ ago, model = "claude-sonnet", provider = "claude", apiKey = null, latency }) {
  detailSeq += 1;
  adapter.run(
    `INSERT INTO requestDetails (id, timestamp, provider, model, apiKey, status, data) VALUES (?, ?, ?, ?, ?, 'success', ?)`,
    [`bd-${detailSeq}`, iso(ago), provider, model, apiKey, JSON.stringify(latency == null ? {} : { latency: { total: latency } })],
  );
}

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-usage-breakdown-"));
  process.env.DATA_DIR = tempDir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
  adapter = await (await import("@/lib/db/driver.js")).getAdapter();
  ({ GET } = await import("../../src/app/api/usage/breakdown/route.js"));

  await db.createUser({ username: "breakdown.admin", email: "admin@example.com", password: "password-admin" });
  alice = await db.createUser({ username: "alice", email: "alice@example.com", password: "password-alice" });
  const bob = await db.createUser({ username: "bob", email: "bob@example.com", password: "password-bob" });
  aliceKey = await db.createApiKey("alice-cli", "machine-a", alice.id);
  bobKey = await db.createApiKey("bob-ci", "machine-b", bob.id);
  await db.createProviderNode({ id: NODE_ID, type: "openai-compatible-chat", name: "House gateway", prefix: "hg" });

  // One model under two providers, one custom provider, failures, and both ownerless buckets.
  insertUsage({ ago: 0.2 * HOUR, apiKey: aliceKey.key });
  insertUsage({ ago: 3 * HOUR, apiKey: aliceKey.key, provider: NODE_ID, cost: 2 });
  insertUsage({ ago: 4 * HOUR, apiKey: aliceKey.key, status: "error_502", cost: 0, prompt: 0, completion: 0, tokens: {} });
  insertUsage({ ago: 5 * HOUR, apiKey: bobKey.key, status: "rate_limited", cost: 0, prompt: 0, completion: 0, tokens: {} });
  insertUsage({ ago: 6 * HOUR, apiKey: bobKey.key, model: "gpt", provider: "openai", cost: 1 });
  insertUsage({ ago: 7 * 24 * HOUR - HOUR, apiKey: bobKey.key, cost: 4 });
  insertUsage({ ago: 20 * 24 * HOUR, apiKey: aliceKey.key, cost: 8 });
  insertUsage({ ago: 2 * HOUR, model: "local-model", provider: "ollama-local" });
  insertUsage({ ago: 2 * HOUR, apiKey: DELETED_KEY });
  insertUsage({ ago: 2 * HOUR, model: null, provider: null });
  // Older rows can disagree: columns empty, counts only in the JSON record.
  insertUsage({ ago: 2 * HOUR, apiKey: aliceKey.key, prompt: 0, completion: 0, tokens: { input_tokens: 700, output_tokens: 30, cache_read_input_tokens: 5 } });

  insertDetail({ ago: HOUR, apiKey: aliceKey.key, latency: 1000 });
  insertDetail({ ago: HOUR, apiKey: aliceKey.key, latency: 3000 });
  insertDetail({ ago: HOUR, apiKey: aliceKey.key, latency: null });
  insertDetail({ ago: HOUR, apiKey: bobKey.key, latency: 9000 });
});

afterAll(() => {
  adapter?.close?.();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
});

beforeEach(() => {
  mocks.getDashboardAccount.mockResolvedValue({ id: "admin", role: "admin" });
});

const call = (query) => GET({ url: `http://localhost/api/usage/breakdown?${new URLSearchParams(query)}` });

const read = async (query) => {
  const response = await call(query);
  expect(response.status).toBe(200);
  return response.body;
};

function expectSameFigures(actual, row) {
  expect(actual.requests).toBe(row.requests);
  expect(actual.promptTokens).toBe(row.promptTokens);
  expect(actual.completionTokens).toBe(row.completionTokens);
  expect(actual.cost).toBeCloseTo(row.cost, 9);
}

const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

describe("usage breakdown totals", () => {
  it.each(PERIODS)("match every ranking row for %s", async (period) => {
    // What the overview asks for: scope=system with an activity offset.
    const stats = await db.getUsageStats(period, { forceHistory: true, accountView: false, activityOffset: 0 });

    for (const row of Object.values(stats.byUser)) {
      const body = await read({ type: "user", id: row.userId, period });
      expectSameFigures(body.totals, row);
      expect(body.subject.name).toBe(row.username);
      expect(sum(body.models, "requests")).toBe(row.requests);
      expect(sum(body.providers, "requests")).toBe(row.requests);
    }
    for (const row of Object.values(stats.byModel)) {
      const body = await read({ type: "model", id: row.rawModel || "", provider: row.providerId || "", period });
      expectSameFigures(body.totals, row);
      expect(body.totals.cachedTokens).toBe(row.cachedTokens);
      expect(sum(body.users, "requests")).toBe(row.requests);
    }
    for (const row of Object.values(stats.byProvider)) {
      const id = row.providerId === "null" ? "" : row.providerId;
      const body = await read({ type: "provider", id, period });
      expectSameFigures(body.totals, row);
      expect(body.totals.cachedTokens).toBe(row.cachedTokens);
      expect(sum(body.models, "requests")).toBe(row.requests);
      expect(body.system.requests).toBe(stats.totalRequests);
      expect(body.system.cost).toBeCloseTo(stats.totalCost, 9);
      expect(body.system.tokens).toBe(stats.totalPromptTokens + stats.totalCompletionTokens);
    }
  });

  it.each(PERIODS)("equal the sum of the trend for %s", async (period) => {
    for (const query of [{ type: "user", id: alice.id }, { type: "provider", id: "claude" }]) {
      const { points, totals } = await read({ ...query, period });
      expect(sum(points, "requests")).toBe(totals.requests);
      expect(sum(points, "cost")).toBeCloseTo(totals.cost, 9);
      expect(sum(points, "tokens")).toBe(totals.promptTokens + totals.completionTokens);
    }
  });

  it("keeps the same model apart under different providers and names custom providers", async () => {
    const direct = await read({ type: "model", id: "claude-sonnet", provider: "claude", period: "24h" });
    const custom = await read({ type: "model", id: "claude-sonnet", provider: NODE_ID, period: "24h" });
    expect(custom.totals).toMatchObject({ requests: 1, cost: 2 });
    expect(direct.totals.requests).toBeGreaterThan(1);
    expect(custom.subject.providerName).toBe("House gateway");
    // Both list every provider of the model, so an administrator can compare them.
    for (const body of [direct, custom]) {
      expect(body.providers).toHaveLength(2);
      expect(body.providers).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: "claude", requests: direct.totals.requests, promptTokens: direct.totals.promptTokens }),
        expect.objectContaining({ id: NODE_ID, name: "House gateway", requests: 1, cost: 2 }),
      ]));
    }
    expect((await read({ type: "provider", id: NODE_ID, period: "24h" })).subject.name).toBe("House gateway");
  });

  it("reports outcomes, and timing only from requests that recorded it", async () => {
    const body = await read({ type: "user", id: alice.id, period: "24h" });
    expect(body.byStatus).toEqual({ success: 3, error: 1, rate_limited: 0, other: 0 });
    expect(body.latency).toEqual({ count: 2, p50: 2000, p95: 2900 });
  });

  it("answers an account without traffic with zeros", async () => {
    const idle = await db.createUser({ username: "idle", email: "idle@example.com", password: "password-idle" });
    const body = await read({ type: "user", id: idle.id, period: "24h" });
    expect(body.totals).toMatchObject({ requests: 0, cost: 0, lastUsed: null });
    expect(body).toMatchObject({ points: [], models: [], providers: [], keys: [] });
  });
});

describe("usage breakdown access", () => {
  it("refuses accounts that are not administrators", async () => {
    for (const account of [null, { id: "user", role: "user" }]) {
      mocks.getDashboardAccount.mockResolvedValue(account);
      expect(await call({ type: "user", id: alice.id })).toMatchObject({ status: 403, body: { error: "Administrator access required" } });
    }
  });

  it("names keys without ever returning one", async () => {
    const queries = [
      { type: "user", id: alice.id }, { type: "user", id: "__unassigned__" }, { type: "user", id: "__local__" },
      { type: "provider", id: "claude" }, { type: "model", id: "claude-sonnet", provider: "claude" },
    ];
    for (const query of queries) {
      const payload = JSON.stringify(await read({ ...query, period: "all" }));
      for (const secret of [aliceKey.key, bobKey.key, DELETED_KEY]) expect(payload).not.toContain(secret);
    }
    expect((await read({ type: "user", id: alice.id, period: "all" })).keys).toEqual([
      expect.objectContaining({ id: aliceKey.id, name: "alice-cli" }),
    ]);
    expect((await read({ type: "user", id: "__unassigned__", period: "all" })).keys).toEqual([
      expect.objectContaining({ id: null, deleted: true, tail: "9f3c", requests: 1 }),
    ]);
  });

  it("rejects bad input and unknown accounts, and treats ids as data", async () => {
    expect((await call({ type: "key", id: "x" })).status).toBe(400);
    expect((await call({ type: "user", id: "" })).status).toBe(400);
    expect((await call({ type: "provider" })).status).toBe(400);
    expect((await call({ type: "model", id: "claude-sonnet" })).status).toBe(400);
    expect((await call({ type: "provider", id: "claude", period: "2y" })).status).toBe(400);
    expect((await call({ type: "user", id: "nobody" })).status).toBe(404);
    expect((await call({ type: "user", id: "constructor" })).status).toBe(404);
    expect((await read({ type: "provider", id: "' OR 1=1 --", period: "all" })).totals.requests).toBe(0);
  });
});
