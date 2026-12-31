// "Usage by model" shows a provider's name but links with its id: a custom provider's
// name is not what its requests are stored under.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const originalDataDir = process.env.DATA_DIR;
let tempDir;
let db;
let key;
let node;

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-model-provider-"));
  process.env.DATA_DIR = tempDir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
  await db.updateSettings({ enableObservability: true, observabilityBatchSize: 1 });
  const user = await db.createUser({ username: "customer", email: "customer@example.test", password: "a-long-Passw0rd" });
  key = await db.createApiKey("App", "machine", user.id);
  node = await db.createProviderNode({ id: "openai-compatible-chat-test", type: "openai-compatible", name: "My own server", prefix: "mine", baseUrl: "http://localhost:9" });
  const call = { model: "llama", apiKey: key.key, endpoint: "/v1/chat/completions", timestamp: new Date().toISOString(), tokens: { prompt_tokens: 10, completion_tokens: 1 } };
  await db.saveRequestUsage({ ...call, provider: node.id, detailId: "custom-1" });
  await db.saveRequestDetail({ ...call, id: "custom-1", provider: node.id, status: "success", latency: { total: 5 }, request: {}, response: {} });
  await db.saveRequestUsage({ ...call, provider: "openai", detailId: "builtin-1" });
  await new Promise((resolve) => setTimeout(resolve, 200));
});

afterAll(() => {
  if (originalDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = originalDataDir;
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Windows keeps the database file open until the process ends.
  }
});

const modelRows = async (period, options) => Object.values((await db.getUsageStats(period, options)).byModel);

describe("usage by model", () => {
  it.each([["an account's page, from single requests", "30d", true], ["the system, from daily totals", "30d", false], ["the last day", "24h", false]])("carries the provider id for %s", async (_label, period, filtered) => {
    const rows = await modelRows(period, filtered ? { apiKeyFilter: [key.key] } : {});
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.providerId === node.id)).toMatchObject({ provider: "My own server", rawModel: "llama" });
    expect(rows.find((row) => row.providerId === "openai")).toMatchObject({ provider: "openai", rawModel: "llama" });
  });

  it("finds the requests behind the row with that id, not with the name", async () => {
    const [row] = (await modelRows("30d", { apiKeyFilter: [key.key] })).filter((item) => item.provider === "My own server");
    expect((await db.getRequestDetails({ provider: row.providerId, model: row.rawModel })).details).toHaveLength(1);
    expect((await db.getRequestDetails({ provider: row.provider, model: row.rawModel })).details).toHaveLength(0);
  });

  it("never tells an account which provider served it", async () => {
    const stats = await db.getUsageStats("30d", { apiKeyFilter: [key.key], accountView: true });
    expect(stats.totalRequests).toBe(2);
    expect(JSON.stringify(stats)).not.toMatch(/provider|openai|My own server/);
  });

  it("is what the account page links with", () => {
    const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../src/app/(dashboard)/dashboard/users/[id]/UserDetailsClient.js"), "utf8");
    expect(page).toContain("provider: model.providerId");
  });
});
