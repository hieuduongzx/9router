import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { imageModelsForKey } from "@/shared/constants/imageModels.js";

const session = vi.hoisted(() => ({ account: null }));
vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAccount: async () => session.account }));
const flare = "gpt-image-2.6-flare";
const sunburst = "gpt-image-2.6-sunburst";
const connection = { provider: "codex", authType: "oauth", accessToken: "private-token", email: "owner@example.test", isActive: true };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "router2k-playground-"));
const original = process.env.DATA_DIR;
const endpoint = "http://localhost/v1/images/generations";
const mockImage = { data: [{ b64_json: "aW1hZ2U=" }], usage: { input_tokens: 100, output_tokens: 200 } };
let db, adapter, account, key, api, catalog, describeImageModels, modelsApi, chatApi, listApi, editApi;

beforeAll(async () => {
  process.env.DATA_DIR = dir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  adapter = await (await import("@/lib/db/driver.js")).getAdapter();
  // The first local account is automatically the administrator.
  await db.createUser({ username: "admin", email: "admin@example.test", password: "password-admin" });
  account = await db.createUser({ username: "caller", email: "caller@example.test", password: "password-caller" });
  expect(account.role).toBe("user");
  await db.createProviderConnection(connection);
  await db.updateSettings({ enableObservability: true, observabilityBatchSize: 1 });
  await db.updatePricing({ codex: { [flare]: { input: 10, output: 100 }, [sunburst]: { input: 10, output: 100 } } });
  ({ GET: catalog } = await import("@/app/api/account/image-models/route.js"));
  ({ describeImageModels } = await import("@/lib/playgroundImages.js"));
  ({ handleImageGeneration: api } = await import("@/sse/handlers/imageGeneration.js"));
  ({ GET: modelsApi } = await import("@/app/api/v1/models/[...model]/route.js"));
  ({ GET: listApi } = await import("@/app/api/v1/models/route.js"));
  ({ POST: chatApi } = await import("@/app/api/v1/chat/completions/route.js"));
  ({ POST: editApi } = await import("@/app/api/v1/images/edits/route.js"));
});

beforeEach(async () => {
  key = await db.createApiKey("My app", "image-machine", account.id);
  adapter.run("UPDATE users SET creditCents = 500 WHERE id = ?", [account.id]);
  session.account = account;
  await db.updateSettings({ playgroundImageModels: [flare, sunburst] });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(mockImage)));
});

afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  adapter?.close();
  delete globalThis._dbAdapter;
  fs.rmSync(dir, { recursive: true, force: true });
  if (original === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = original;
});

const list = (manage = "") => catalog(new Request("http://localhost/api/account/image-models" + manage));
const generate = (model, { token = key.key, stream = false, prompt = "a red kite", ...options } = {}) =>
  api(new Request(endpoint, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, Accept: stream ? "text/event-stream" : "application/json" },
    body: JSON.stringify({ prompt, model, ...options }),
  }));

const chatPath = "/v1/chat/completions";
const chat = (model, options = {}, { token = key.key, path = chatPath, signal } = {}) =>
  chatApi(new Request("http://localhost" + path, {
    method: "POST", signal,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: "a red kite" }], ...options }),
  }));
const discovery = () => listApi(new Request("http://localhost/v1/models", {
  headers: { Authorization: "Bearer " + key.key },
}));

describe("Playground image catalog", () => {
  const available = (config, connections = [connection], disabled = {}) =>
    describeImageModels(config, connections, disabled).filter((m) => m.available).map((m) => m.id);
  const both = { playgroundImageModels: [flare, sunburst] };

  it("requires an explicit selection and respects previous media configuration", () => {
    expect(available({})).toEqual([]);
    expect(available({ mediaGenModel: "cx/" + flare })).toEqual([flare]);
    expect(available({ mediaGenModel: flare, playgroundImageModels: [] })).toEqual([]);
    expect(available({ playgroundImageModels: ["made-up"] })).toEqual([]);
  });

  it("checks active credentials, plan restrictions, connection allowlists and disabled ids", () => {
    expect(available(both, [])).toEqual([]);
    expect(available(both, [{ ...connection, isActive: false }])).toEqual([]);
    expect(available(both, [{ ...connection, accessToken: "" }])).toEqual([]);
    expect(available(both, [{ ...connection, providerSpecificData: { chatgptPlanType: "free" } }])).toEqual([]);
    expect(available(both, [{ ...connection, providerSpecificData: { enabledModels: [sunburst] } }])).toEqual([sunburst]);
    expect(available(both, [connection], { codex: [sunburst] })).toEqual([flare]);
    expect(available(both, [connection], { cx: ["*"] })).toEqual([]);
  });

  it("shares no upstream details with the account and allows management only to admins", async () => {
    const { models } = await (await list()).json();
    expect(models.map((m) => m.id)).toEqual([flare, sunburst]);
    expect(JSON.stringify(models)).not.toMatch(/owner@|private-token|codex|connected|pricingTarget/i);
    expect(imageModelsForKey(models, { access: { restricted: true, allow: ["CX/" + flare] } })).toEqual([models[0]]);
    expect(imageModelsForKey(models, { access: { restricted: true, allow: [] } })).toEqual([]);
    expect((await list("?manage=1")).status).toBe(403);
    session.account = { role: "admin" };
    expect((await (await list("?manage=1")).json()).models[0]).toMatchObject({ enabled: true, connected: true, available: true });
    session.account = null;
    expect((await list()).status).toBe(403);
  });
});

describe("Published image edits", () => {
  const path = "/v1/images/edits";
  const mime = "image/png";
  const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5o0AAAAASUVORK5CYII=", "base64");
  const png = "data:image/png;base64," + bytes.toString("base64");
  const webp = "data:image/webp;base64," + Buffer.from("RIFF1234WEBP").toString("base64");
  const upload = (model = flare, name = "image") => {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", "  private edit instructions  ");
    form.append("quality", "high");
    form.append("n", "1");
    form.append(name, new Blob([bytes], { type: mime }), "personal.png");
    return form;
  };
  const edit = (body, headers = {}) => editApi(new Request("http://localhost" + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + key.key, ...headers },
    body,
  }));

  it.each([[flare, "image"], [sunburst, "image[]"]])("uploads files to %s once, in order, with one charge", async (model, field) => {
    const form = upload(model, field);
    form.append(field, new Blob(["RIFF1234WEBP"], { type: "application/octet-stream" }), "personal.webp");
    const response = await edit(form);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual(mockImage.data);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/images\/edits$/);
    expect(JSON.parse(options.body)).toEqual({
      model, prompt: "private edit instructions", n: 1, size: "auto", quality: "high", background: "auto",
      images: [{ image_url: png }, { image_url: webp }],
    });
    const rows = adapter.all("SELECT * FROM usageHistory WHERE apiKey = ?", [key.key]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ endpoint: path, model, cost: 0.021 });
    const stats = await db.getUsageStats("24h", { accountView: true, apiKeyFilter: [key.key], activityOffset: 420 });
    expect(stats.byModel[model].images).toBe(1);
    await vi.waitFor(async () => {
      const log = adapter.get("SELECT data FROM requestDetails WHERE id = ?", [JSON.parse(rows[0].meta).detailId]);
      expect(log.data).not.toMatch(/private|personal|base64|iVBOR|aW1hZ2U=/);
      expect((await db.getUserById(account.id)).creditCents).toBe(497);
    });
  });

  it("supports inline JSON edits and image streaming", async () => {
    const r = await edit(JSON.stringify({ model: flare, prompt: "crop", images: [{ image_url: png }] }),
      { "Content-Type": "application/json", Accept: "text/event-stream" });
    expect(r.headers.get("Content-Type")).toContain("text/event-stream");
    expect(await r.text()).toContain("aW1hZ2U=");
    expect(JSON.parse(fetch.mock.calls[0][1].body).images).toEqual([{ image_url: png }]);
  });

  it.each([flare, sunburst])("takes only the last user turn's inline references for %s", async (model) => {
    const response = await chat(model, { messages: [
      { role: "user", content: [{ type: "image_url", image_url: { url: "data:old" } }] },
      { role: "user", content: [
        { type: "text", text: "New sky" },
        { type: "image_url", image_url: { url: png } },
        { type: "input_image", image_url: webp },
      ] },
    ], stream: true });
    expect(await response.text()).toContain("data:image/png;base64,aW1hZ2U=");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toMatch(/images\/edits$/);
    expect(JSON.parse(fetch.mock.calls[0][1].body).images).toEqual([{ image_url: png }, { image_url: webp }]);
    expect((await (await discovery()).json()).data.find((m) => m.id === model)).toMatchObject({
      endpoints: expect.arrayContaining([path]), capabilities: expect.arrayContaining(["edit", "multiImage"]),
    });
  });

  it("refuses invalid or absent references instead of turning an edit into a paid generation", async () => {
    for (const url of ["https://example.test/image.jpg", "data:image/png;base64,abcd", png.replace("png", "jpeg"), png + "=", null]) {
      const content = [{ type: "text", text: "edit" }, { type: "image_url", image_url: { url } }];
      expect((await chat(flare, { messages: [{ role: "user", content }] })).status).toBe(400);
    }
    const missing = upload();
    missing.delete("image");
    expect((await edit(missing)).status).toBe(400);
    const bad = upload();
    bad.set("image", new Blob(["<svg/>"], { type: mime }), "fake.png");
    expect((await edit(bad)).status).toBe(415);
    expect((await edit(upload("not-an-image-model"))).status).toBe(400);
    const mask = upload();
    mask.append("mask", new Blob([bytes], { type: mime }), "mask.png");
    expect((await edit(mask)).status).toBe(400);
    const tooMany = upload();
    for (let i = 0; i < 4; ++i) tooMany.append("image[]", new Blob([bytes], { type: mime }), "repeat.png");
    expect((await edit(tooMany)).status).toBe(413);
    expect((await edit(upload(), { "Content-Length": "32000000" })).status).toBe(413);
    expect(fetch).not.toHaveBeenCalled();
    expect((await db.getUserById(account.id)).creditCents).toBe(500);
  });

  it("requires a published, allowed model and a funded key before editing", async () => {
    expect((await edit(upload(), { Authorization: "Bearer invalid" })).status).toBe(401);
    await db.updateSettings({ playgroundImageModels: [flare] });
    expect((await edit(upload(sunburst))).status).toBe(404);
    await db.updateApiKey(key.id, { access: { restricted: true, allow: [sunburst] } });
    expect((await edit(upload(flare))).status).toBe(403);
    adapter.run("UPDATE users SET creditCents = 0 WHERE id = ?", [account.id]);
    expect((await edit(upload(flare))).status).toBe(402);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("Published text-to-image models via Chat Completions", () => {
  it.each([flare, sunburst])("generates %s from the last user message and charges once", async (model) => {
    const response = await chat(model, {
      messages: [
        { role: "system", content: "private instructions" },
        { role: "user", content: "old question" },
        { role: "assistant", content: "![old](data:image/png;base64,AAA)" },
        { role: "user", content: [{ type: "text", text: " a red kite " }, { type: "text", text: "in the sky" }] },
      ],
      temperature: 0.7, tools: [{ type: "web_search" }], quality: "high", stream: false,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const message = { role: "assistant", content: "![Generated image](data:image/png;base64,aW1hZ2U=)" };
    expect(await response.json()).toEqual({
      id: expect.stringMatching(/^chatcmpl-/), model, created: expect.any(Number), object: "chat.completion",
      choices: [{ index: 0, message, finish_reason: "stop" }],
      usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/images\/generations$/);
    expect(JSON.parse(options.body)).toEqual({
      model, prompt: "a red kite\nin the sky", n: 1, size: "auto", quality: "high", background: "auto", output_format: "png",
    });
    const rows = adapter.all("SELECT * FROM usageHistory WHERE apiKey = ?", [key.key]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ endpoint: chatPath, model, promptTokens: 100, completionTokens: 200, cost: 0.021 });
    const stats = await db.getUsageStats("24h", { accountView: true, apiKeyFilter: [key.key], activityOffset: 420 });
    expect(stats.activity.buckets.reduce((total, slot) => total + slot.images, 0)).toBe(1);
    expect(stats.byModel[model].images).toBe(1);
    await vi.waitFor(async () => {
      const log = adapter.get("SELECT data FROM requestDetails WHERE id = ?", [JSON.parse(rows[0].meta).detailId]);
      expect(JSON.parse(log.data)).toMatchObject({ request: { stream: false, endpoint: chatPath, model }, cost: 0.021 });
      expect(log.data).not.toMatch(/red kite|old question|private|aW1hZ2U=|base64|owner@/);
      expect((await db.getUserById(account.id)).creditCents).toBe(497);
    });
  });

  it("streams large images as bounded OpenAI deltas, with optional usage and one terminator", async () => {
    const b64 = "ABCD".repeat(28_000);
    fetch.mockResolvedValueOnce(Response.json({ ...mockImage, data: [{ b64_json: b64 }] }));
    const response = await chat("cx/" + sunburst, { stream: true, stream_options: { include_usage: true } },
      { path: "/api/v1/chat/completions?response_format=binary" });
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const text = await response.text();
    expect(text).not.toContain("event:");
    const lines = text.split("\n").filter((line) => line.startsWith("data: "));
    expect(lines.pop()).toBe("data: [DONE]");
    expect(lines.every((line) => line.length < 20000)).toBe(true);
    const chunks = lines.map((line) => JSON.parse(line.slice(6)));
    expect(new Set(chunks.map(({ id }) => id)).size).toBe(1);
    expect(chunks.every((chunk) => chunk.model === sunburst && chunk.object === "chat.completion.chunk")).toBe(true);
    expect(chunks.pop()).toMatchObject({ choices: [], usage: { total_tokens: 300 } });
    expect(chunks.at(-1).choices[0]).toMatchObject({ finish_reason: "stop" });
    expect(chunks[0].choices[0].delta.role).toBe("assistant");
    expect(chunks.map((c) => c.choices[0].delta.content || "").join("")).toBe(`![Generated image](data:image/png;base64,${b64})`);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.waitFor(async () => expect((await db.getUserById(account.id)).creditCents).toBe(497));
  });

  it("passes explicit image options to the provider without forwarding arbitrary chat fields", async () => {
    const output = [{ type: "image_generation_call", result: "UklGRjQ=" }];
    fetch.mockResolvedValueOnce(new Response(`event: response.completed\ndata: ${JSON.stringify({ response: { output } })}\n\n`));
    const response = await chat(flare, { size: "1536x1024", quality: "medium", output_format: "webp", max_tokens: 10 });
    expect(response.ok).toBe(true);
    const completion = await response.json();
    expect(completion.choices[0].message.content).toBe("![Generated image](data:image/webp;base64,UklGRjQ=)");
    expect(completion.usage).toBeUndefined();
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.tools[0]).toMatchObject({ type: "image_generation", model: flare, size: "1536x1024", quality: "medium", output_format: "webp" });
    expect(body).not.toHaveProperty("max_tokens");
    expect(adapter.all("SELECT cost FROM usageHistory WHERE apiKey = ?", [key.key])).toEqual([{ cost: 0 }]);
  });

  it("applies publication, quota and key restrictions to chat discovery and generation", async () => {
    const ids = async () => (await (await discovery()).json()).data.map((m) => m.id);
    expect(await ids()).toEqual([flare, sunburst]);
    await db.updateSettings({ playgroundImageModels: [flare], restrictToPublishedModels: false });
    expect(await ids()).toEqual([flare]);
    for (const id of [sunburst, "cx/" + sunburst, "codex/" + sunburst]) expect((await chat(id)).status).toBe(404);
    await db.updateSettings({ playgroundImageModels: [flare, sunburst], restrictToPublishedModels: true });
    await db.updateApiKey(key.id, { access: { restricted: true, allow: ["cx/" + sunburst] }, limit: { type: "tokens", value: 100, reset: "never" } });
    expect(await ids()).toEqual([sunburst]);
    expect((await chat(flare, { stream: true })).status).toBe(403);
    expect((await chat("codex/" + flare)).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
    expect((await chat(sunburst)).status).toBe(200);
    expect((await chat(sunburst)).status).toBe(429);
    expect((await generate(sunburst)).status).toBe(429);
    expect((await discovery()).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.waitFor(async () => expect((await db.getUserById(account.id)).creditCents).toBe(497));
  });

  it("refuses malformed requests, non-chat protocols and unbillable keys before contacting a provider", async () => {
    for (const options of [
      { messages: [] }, { messages: [{ role: "system", content: "test" }] },
      { messages: [{ role: "user", content: "test" }, { role: "user", content: " " }] },
      { messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: "https://example.test" } }] }] },
      { n: 2 }, { size: {} }, { output_format: "svg" }, { quality: [] }, { stream: "false" },
    ]) expect((await chat(flare, options)).status).toBe(400);
    for (const path of ["/v1/messages", "/v1/responses", "/v1/api/chat"]) {
      expect((await chat(flare, {}, { path })).status).toBe(400);
    }
    expect((await chat(flare, {}, { token: "invalid" })).status).toBe(401);
    await db.updateApiKey(key.id, { expiresAt: new Date(0).toISOString() });
    expect((await chat(flare)).status).toBe(401);
    adapter.run("UPDATE users SET creditCents = 0 WHERE id = ?", [account.id]);
    expect((await chat(flare)).status).toBe(402);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("delivers a signed HTTPS link in Markdown without fetching it or returning upstream metadata", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: [{ url: "https://cdn.example.test/file(1)?sig=abc", revised_prompt: "private" }] }));
    const response = await chat(flare, { stream: true });
    const events = await response.text();
    expect(events).toContain("![Generated image](https://cdn.example.test/file%281%29?sig=abc)");
    expect(events).not.toMatch(/private|usage|revised_prompt/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("propagates client cancellation to the provider and leaves the balance untouched", async () => {
    let started;
    const ready = new Promise((resolve) => { started = resolve; });
    fetch.mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      started(signal);
    }));
    const response = await chat(flare, { stream: true });
    const reader = response.body.getReader();
    await reader.read();
    const signal = await ready;
    await reader.cancel();
    expect(signal.aborted).toBe(true);
    expect((await reader.read()).done).toBe(true);
    expect(adapter.all("SELECT cost FROM usageHistory WHERE apiKey = ?", [key.key])).toEqual([]);
    expect((await db.getUserById(account.id)).creditCents).toBe(500);
  });

  it("returns safe chat errors on a failed stream or an unsafe provider result, with no charge", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: [{ url: "javascript:alert(1)" }], usage: mockImage.usage }));
    expect((await chat(flare)).status).toBe(502);
    fetch.mockResolvedValueOnce(Response.json({ error: { message: "owner@example.test private-token" } }, { status: 400 }));
    const events = await (await chat(sunburst, { stream: true })).text();
    expect(events).toContain('data: {"error":');
    expect(events).toContain("data: [DONE]");
    expect(events).not.toMatch(/event:|owner@|private-token|codex|chat.completion.chunk/i);
    const rows = adapter.all("SELECT cost, status FROM usageHistory WHERE apiKey = ?", [key.key]);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.cost === 0 && row.status.startsWith("error"))).toBe(true);
    expect((await db.getUserById(account.id)).creditCents).toBe(500);
  });
});

describe("Image requests with real API keys in an isolated database", () => {
  it.each([flare, sunburst])("sends %s through native Images and records exactly one charge to the caller", async (model) => {
    const response = await generate(model, { quality: "high", size: "auto", stream: model === sunburst });
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain("aW1hZ2U=");
    if (model === sunburst) expect(text).toContain("event: done");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/images\/generations$/);
    expect(JSON.parse(options.body)).toMatchObject({ model, prompt: "a red kite", quality: "high", n: 1 });
    const rows = adapter.all("SELECT * FROM usageHistory WHERE apiKey = ?", [key.key]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ model, promptTokens: 100, completionTokens: 200, cost: 0.021 });
    expect(JSON.parse(rows[0].meta).publicModel).toBe(model);
    const stats = await db.getUsageStats("24h", { accountView: true, apiKeyFilter: [key.key], activityOffset: 420 });
    expect(stats.activity.buckets.reduce((total, slot) => total + slot.images, 0)).toBe(1);
    expect(Object.values(stats.byApiKey)[0]).toMatchObject({ keyId: key.id, images: 1, rawModel: model });
    expect(stats.byModel[model].images).toBe(1);
    const { detailId } = JSON.parse(rows[0].meta);
    await vi.waitFor(() => {
      const log = adapter.get("SELECT data FROM requestDetails WHERE id = ?", [detailId]);
      expect(JSON.parse(log.data)).toMatchObject({ status: "success", publicModel: model, response: { status: 200 }, cost: 0.021 });
      expect(log.data).not.toContain(key.key);
      expect(log.data).not.toMatch(/a red kite|private-token|aW1hZ2U=|owner@/);
    });
    await vi.waitFor(async () => expect((await db.getUserById(account.id)).creditCents).toBe(497));
  });

  it("applies the same publication and key selection to media_gen", async () => {
    const { executeMediaGenCall } = await import("@/sse/services/mediaGenTool.js");
    const run = (model) => executeMediaGenCall({ args: { prompt: "a kite", model }, apiKey: key.key });
    await db.updateApiKey(key.id, { access: { restricted: true, allow: [flare] } });
    expect(await run(sunburst)).toMatchObject({ ok: false, status: 403 });
    await db.updateSettings({ playgroundImageModels: [] });
    expect(await run("cx/" + flare)).toMatchObject({ ok: false, status: 404 });
    expect(fetch).not.toHaveBeenCalled();
    await db.updateSettings({ playgroundImageModels: [flare] });
    expect(await run("cx/" + flare)).toMatchObject({ ok: true, data: { data: mockImage.data } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(adapter.all("SELECT cost FROM usageHistory WHERE apiKey = ?", [key.key])).toEqual([{ cost: 0.021 }]);
    await vi.waitFor(async () => expect((await db.getUserById(account.id)).creditCents).toBe(497));
  });

  it("blocks disabled names, user-supplied prefixes, blank prompts, expired keys and empty balances before fetch", async () => {
    await db.updateSettings({ playgroundImageModels: [sunburst] });
    for (const id of [flare, "cx/" + flare, "codex/" + flare]) expect((await generate(id)).status).toBe(404);
    expect((await generate(sunburst, { prompt: "    " })).status).toBe(400);
    expect((await generate(sunburst, { token: "invalid" })).status).toBe(401);
    await db.updateApiKey(key.id, { expiresAt: new Date(0).toISOString() });
    expect((await generate(sunburst)).status).toBe(401);
    adapter.run("UPDATE users SET creditCents = 0 WHERE id = ?", [account.id]);
    expect((await generate(sunburst)).status).toBe(402);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("enforces the selected model and key budget in both discovery and generation", async () => {
    await db.updateApiKey(key.id, { access: { restricted: true, allow: [flare] }, limit: { type: "tokens", value: 100, reset: "never" } });
    const discover = () => modelsApi(new Request("http://localhost/v1/models/image", {
      headers: { Authorization: "Bearer " + key.key },
    }), { params: { model: ["image"] } });
    expect((await (await discover()).json()).data.map((m) => m.id)).toEqual([flare]);
    expect((await generate(sunburst)).status).toBe(403);
    expect((await generate(flare)).ok).toBe(true);
    expect((await generate(flare)).status).toBe(429);
    expect((await discover()).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.waitFor(async () => expect((await db.getUserById(account.id)).creditCents).toBe(497));
  });

  it("records an upstream error without disclosing it or charging the key", async () => {
    fetch.mockResolvedValueOnce(Response.json({ error: { message: "owner@example.test: private-token" } }, { status: 400 }));
    const response = await generate(sunburst, { stream: true });
    const events = await response.text();
    expect(events).toContain("event: error");
    expect(events).not.toMatch(/owner@|private-token|codex/i);
    const rows = adapter.all("SELECT cost, status FROM usageHistory WHERE apiKey = ?", [key.key]);
    expect(rows).toHaveLength(1);
    expect(rows[0].cost).toBe(0);
    expect(rows[0].status).toContain("error");
    await vi.waitFor(() => {
      const log = adapter.get("SELECT data FROM requestDetails WHERE apiKey = ?", [key.key]);
      expect(JSON.parse(log.data).response.status).toBe(400);
      expect(log.data).not.toMatch(/owner@|private-token|a red kite/);
    });
    expect((await db.getUserById(account.id)).creditCents).toBe(500);
  });
});
