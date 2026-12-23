import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  account: null,
  prefs: {},
  settings: {},
  updateUserSettings: vi.fn(),
  updateSettings: vi.fn(),
}));

vi.mock("next/server", () => ({ NextResponse: { json: (body, init) => ({ status: init?.status || 200, body }) } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "session" }) }) }));
vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAuthSession: async () => ({ userId: "u1" }) }));
vi.mock("@/lib/db/repos/usersRepo", () => ({ getUserById: async () => mocks.account }));
vi.mock("@/lib/db/repos/userSettingsRepo", () => ({
  DEFAULT_USER_TOKEN_SAVER_SETTINGS: { headroomEnabled: false, headroomUrl: "http://localhost:8787" },
  getUserTokenSaverSettings: async () => mocks.prefs,
  updateUserSettings: mocks.updateUserSettings,
}));
vi.mock("@/lib/db/index.js", () => ({ getSettings: async () => mocks.settings, updateSettings: mocks.updateSettings }));

const { GET, PATCH } = await import("../../src/app/api/token-saver/route.js");
const { resolveHeadroomUrl } = await import("../../src/lib/tokenSaver/headroomUrl.js");
const patch = (body) => PATCH({ json: async () => body });

const INTERNAL = "http://169.254.169.254/latest";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.account = { id: "u1", role: "user" };
  mocks.prefs = { headroomEnabled: false, headroomUrl: "http://localhost:8787" };
  mocks.settings = { headroomUrl: "http://compress.example:8787" };
  mocks.updateUserSettings.mockImplementation(async (_id, updates) => ({ ...mocks.prefs, ...updates }));
});

describe("who may choose the compression service address", () => {
  it("drops the address when an ordinary account sends it", async () => {
    const res = await patch({ headroomEnabled: true, headroomUrl: INTERNAL });
    expect(res.status).toBe(200);
    expect(mocks.updateUserSettings).toHaveBeenCalledWith("u1", { headroomEnabled: true });
    expect(mocks.updateSettings).not.toHaveBeenCalled();
    expect(res.body).not.toHaveProperty("headroomUrl");
  });

  it("refuses a request from an ordinary account that only sets the address", async () => {
    expect((await patch({ headroomUrl: INTERNAL })).status).toBe(400);
    expect(mocks.updateUserSettings).not.toHaveBeenCalled();
  });

  it("saves an administrator's address for the whole server", async () => {
    mocks.account.role = "admin";
    const url = "http://10.0.0.5:8787";
    const res = await patch({ headroomUrl: url });
    expect(res.body.headroomUrl).toBe(url);
    expect(mocks.updateSettings).toHaveBeenCalledWith({ headroomUrl: url });
  });

  it.each(["file:///etc/passwd", "localhost", "", 5])("rejects %j as an address", async (headroomUrl) => {
    mocks.account.role = "admin";
    expect((await patch({ headroomUrl })).status).toBe(400);
    expect(mocks.updateSettings).not.toHaveBeenCalled();
  });

  it("does not show the address to an ordinary account", async () => {
    expect((await GET()).body).not.toHaveProperty("headroomUrl");
  });

  it("ignores an address an ordinary account stored before this rule", () => {
    const input = { prefs: { headroomUrl: INTERNAL }, settings: mocks.settings };
    expect(resolveHeadroomUrl({ ...input, role: "user" })).toBe("http://compress.example:8787");
    expect(resolveHeadroomUrl(input)).toBe("http://compress.example:8787");
    expect(resolveHeadroomUrl({ ...input, role: "admin" })).toBe(INTERNAL);
  });
});
