// What an account sees of its own usage: every call, priced as its balance was
// charged, under the route name it called, with nothing about the providers behind it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CHARGED_USD_SQL, chargedUsd } from "../../src/shared/utils/usageCharge.js";

const session = vi.hoisted(() => ({ account: null }));
vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAccount: async () => session.account }));

const originalDataDir = process.env.DATA_DIR;
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
let tempDir;
let db;
let adapter;
let customer;
let admin;
let key;

const read = async (route, query = "") => {
  const { GET } = await import(`@/app/api/usage/${route}/route.js`);
  return (await GET(new Request(`http://localhost/api/usage/${route}?${query}`))).json();
};

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-account-view-"));
  process.env.DATA_DIR = tempDir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
  await db.updateSettings({ enableObservability: true, observabilityBatchSize: 1 });
  adapter = await (await import("@/lib/db/driver.js")).getAdapter();

  admin = await db.createUser({ username: "boss", email: "boss@example.com", password: "password-boss", role: "admin" });
  customer = await db.createUser({ username: "customer", email: "customer@example.com", password: "password-customer" });
  key = await db.createApiKey("App", "machine-app", customer.id);
  const connection = await db.createProviderConnection({ provider: "gemini", authType: "apikey", name: "owner-private@example.com", apiKey: "x" });
  const route = await db.createCombo({ name: "gemini", models: ["gemini/gemini-3-pro-preview"] });
  await db.createCombo({ name: "draft", models: ["gemini/gemini-3-pro-preview"] });
  const { addPublishedModel } = await import("@/lib/db/repos/publishedModelsRepo.js");
  await addPublishedModel(route.id);

  const base = { provider: "gemini", model: "gemini-3-pro-preview", connectionId: connection.id, apiKey: key.key, endpoint: "/v1/chat/completions" };
  // An older row: no route name, no detail id, but a detail saved a moment later.
  adapter.run(
    `INSERT INTO usageHistory(timestamp, provider, model, connectionId, apiKey, endpoint, promptTokens, completionTokens, cost, status, tokens, meta)
     VALUES(?, ?, ?, ?, ?, ?, 100, 10, 0.001, 'ok', '{"prompt_tokens":100,"completion_tokens":10}', '{}')`,
    [ago(50), base.provider, base.model, base.connectionId, base.apiKey, base.endpoint],
  );
  await db.saveRequestDetail({
    id: "old-detail", ...base, timestamp: new Date(new Date(ago(50)).getTime() + 400).toISOString(), status: "success",
    latency: { ttft: 90, total: 900 }, tokens: {}, request: { stream: true, messages: [{ content: "secret prompt" }] }, response: { content: "secret reply" },
  });
  // A row written today, linked to its detail.
  await db.saveRequestUsage({ ...base, timestamp: ago(40), publicModel: "gemini-fast", detailId: "new-detail", tokens: { prompt_tokens: 200, completion_tokens: 20 } });
  adapter.run("UPDATE usageHistory SET cost = 0.019 WHERE json_extract(meta, '$.detailId') = 'new-detail'");
  await db.saveRequestDetail({ id: "new-detail", ...base, timestamp: ago(40), status: "success", latency: { ttft: 10, total: 1234 }, tokens: {}, request: { stream: false }, response: {} });
  await db.saveRequestFailure({ ...base, timestamp: ago(30), publicModel: "gemini", statusCode: 429, message: "quota of owner-private@example.com reached" });
  await db.saveRequestUsage({ ...base, apiKey: "sk-someone-else", timestamp: ago(20), tokens: { prompt_tokens: 1, completion_tokens: 1 } });
  await new Promise((resolve) => setTimeout(resolve, 200));
});

afterAll(() => {
  adapter?.close?.();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
});

const HIDDEN = /owner-private|gemini-3-pro-preview|connectionId|"provider|secret|activeRequests|pending|someone-else/;

describe("an account's own usage", () => {
  it("scopes the hourly grid and flow to the same visible rows as the totals", async () => {
    session.account = { id: customer.id, role: "user" };
    const params = "period=7d&activityOffset=420";
    const stats = await read("stats", params);
    expect(stats.activity).toMatchObject({ weekly: true, minutes: 60, offset: 420 });
    const { buckets } = stats.activity;
    expect(buckets).toHaveLength(168);
    expect(buckets.reduce((sum, cell) => sum + cell.requests, 0)).toBe(3);
    expect(buckets.reduce((sum, cell) => sum + cell.failed, 0)).toBe(1);
    expect(buckets.every((cell) => cell.images === 0)).toBe(true);
    expect(Object.values(stats.byApiKey).map((item) => item.keyId)).toEqual([key.id, key.id]);
    expect(JSON.stringify(stats)).not.toMatch(HIDDEN);
    expect(JSON.stringify(stats)).not.toContain(key.key);
    const blocked = await read("stats", params + "&scope=system");
    expect(blocked.activity.buckets.every((cell) => !cell.requests)).toBe(true);
    expect((await read("stats", "period=7d")).activity).toBeUndefined();
    expect(await read("stats", "activityOffset=841")).toHaveProperty("error");
    expect(await read("stats", "activityOffset=not-an-offset")).toHaveProperty("error");
    session.account = { id: admin.id, role: "admin" };
    const all = await read("stats", params + "&scope=system");
    expect(all.activity.buckets.reduce((sum, cell) => sum + cell.requests, 0)).toBe(4);
  });

  it("rounds in SQL exactly as the balance is debited", () => {
    for (const cost of [0, 0.0000001, 0.001, 0.01, 0.0100001, 0.019, 0.02, 0.29, 1.1, 1.234, 57.29]) {
      expect(adapter.get(`SELECT ${CHARGED_USD_SQL("cost")} AS charged FROM (SELECT ? AS cost)`, [cost]).charged).toBeCloseTo(chargedUsd(cost), 10);
    }
  });

  it("shows charges and route names, and nothing about the providers", async () => {
    session.account = { id: customer.id, role: "user" };
    const stats = await read("stats", "period=24h");
    const chart = await read("chart", "period=24h");
    const { keys } = await read("keys", "period=24h");

    expect(stats).toMatchObject({ totalRequests: 3, byStatus: { success: 2, rate_limited: 1 } });
    expect(stats.totalCost).toBeCloseTo(0.03);
    expect(chart.points.reduce((sum, point) => sum + point.cost, 0)).toBeCloseTo(0.03);
    expect(keys[0].cost).toBeCloseTo(0.03);
    // The published route wins over the draft that has the same model.
    expect(Object.values(stats.byModel).map((row) => row.rawModel).sort()).toEqual(["gemini", "gemini-fast"]);
    expect(stats.recentRequests).toHaveLength(3);
    for (const body of [stats, chart, keys]) expect(JSON.stringify(body)).not.toMatch(HIDDEN);
    expect(await read("providers")).toEqual({ providers: [] });

    const system = await read("stats", "period=24h&scope=system");
    expect(system.totalRequests).toBe(0);
    expect(JSON.stringify(system)).not.toMatch(HIDDEN);
  });

  it("lists every call, with timing where the server still has it", async () => {
    session.account = { id: customer.id, role: "user" };
    const { details, pagination } = await read("request-details", "pageSize=10");
    expect(pagination).toMatchObject({ totalItems: 3, totalPages: 1 });
    expect(details.map((row) => [row.model, row.status, row.cost, row.latency.total])).toEqual([
      ["gemini", "rate_limited", 0, undefined],
      ["gemini-fast", "success", 0.02, 1234],
      ["gemini", "success", 0.01, 900],
    ]);
    expect(details[0].response).toEqual({ redacted: true, status: 429 });
    expect(details[1]).toMatchObject({ id: "new-detail", listedCost: 0.019, charge: 0.02, request: { stream: false } });
    expect(JSON.stringify(details)).not.toMatch(HIDDEN);

    expect((await read("request-details", "model=gemini")).details).toHaveLength(2);
    expect((await read("request-details", "model=gemini-fast")).details).toHaveLength(1);
    expect((await read("request-details", "status=rate_limited")).details).toHaveLength(1);
    // Provider filters say something about providers, so they are ignored here.
    expect((await read("request-details", "provider=openai")).details).toHaveLength(3);
    expect((await read("request-details", "page=2&pageSize=2")).details).toHaveLength(1);
  });

  it("measures the monthly budget by charges", async () => {
    expect(await db.getAccountCharges([key.key], new Date(Date.now() - 3_600_000))).toBeCloseTo(0.03);
    expect(await db.getAccountCharges([], new Date(0))).toBe(0);
  });

  it("still tells an administrator which provider served an account", async () => {
    session.account = { id: admin.id, role: "admin" };
    const { details } = await read("request-details", `userId=${customer.id}`);
    expect(details).toHaveLength(3);
    expect(details[0]).toMatchObject({ provider: "gemini", model: "gemini-3-pro-preview", publicModel: "gemini", response: { status: 429, error: expect.stringContaining("quota") } });
    expect(details[1].cost).toBeCloseTo(0.019);
    expect(JSON.stringify(details)).not.toMatch(/secret/);
  });

  it("ranks routes under their public names", async () => {
    const names = async (period) => (await db.getModelRanking(period)).models.map((row) => row.model);
    expect(await names("7d")).toEqual(["gemini"]);
    expect((await names("24h")).sort()).toEqual(["gemini", "gemini-fast"]);
  });
});
