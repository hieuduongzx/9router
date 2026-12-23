import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ role: "user", core: vi.fn() }));
const settings = { restrictToPublishedModels: false, headroomUrl: "http://compress.example:8787", headroomTimeoutMs: 4321 };

vi.mock("@/lib/db/repos/apiKeysRepo.js", () => ({ getApiKeyByKey: async () => ({ id: "k", access: {} }) }));
vi.mock("@/lib/db/repos/combosRepo.js", () => ({ getCombos: async () => [], getComboByName: async () => undefined }));
vi.mock("@/lib/localDb", () => ({
  getComboByName: async () => undefined,
  getSettings: async () => settings,
  getUserTokenSaverSettings: async () => ({ headroomEnabled: true, headroomUrl: "http://169.254.169.254/latest" }),
  getProviderNodes: async () => [],
  getModelAliases: async () => ({}),
}));
vi.mock("@/sse/services/auth.js", () => ({
  extractApiKey: () => "sk-test",
  authorizeBillableApiKey: async () => ({ ok: true, owner: { id: "owner", role: state.role } }),
  getProviderCredentials: async () => ({ connectionId: "test" }),
}));
vi.mock("@/sse/services/tokenRefresh.js", () => ({ checkAndRefreshToken: async (_, credentials) => credentials }));
vi.mock("open-sse/handlers/chatCore.js", () => ({ handleChatCore: state.core }));

async function send() {
  const { handleChat } = await import("../../src/sse/handlers/chat.js");
  await handleChat(new Request("http://localhost/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "deepseek/deepseek-chat", messages: [{ role: "user", content: "hi" }] }),
  }));
  return state.core.mock.calls[0][0];
}

describe("compression service used for a chat request", () => {
  beforeEach(() => {
    state.core.mockReset().mockResolvedValue({ success: true, response: Response.json({ ok: true }) });
  });

  it("never calls an address stored by an ordinary account", async () => {
    state.role = "user";
    const options = await send();
    expect(options.headroomEnabled).toBe(true);
    expect(options.headroomUrl).toBe(settings.headroomUrl);
  });

  it("uses an administrator's own address", async () => {
    state.role = "admin";
    expect((await send()).headroomUrl).toBe("http://169.254.169.254/latest");
  });

  it("applies the server's compression timeout", async () => {
    expect((await send()).headroomTimeoutMs).toBe(4321);
  });
});
