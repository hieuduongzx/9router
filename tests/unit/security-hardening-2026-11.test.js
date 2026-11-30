// Regression tests for the 2026-11 incident hardening: admin takeover via a
// guessed password, then provider hijack / SSRF / free routes.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  nextResponse: Symbol("next"),
  jsonResponse: vi.fn((body, init) => ({ status: init?.status || 200, body })),
  getSettings: vi.fn(),
  validateApiKey: vi.fn(),
  getConsistentMachineId: vi.fn(),
  verifyDashboardAuthToken: vi.fn(),
  getDashboardAccount: vi.fn(),
}));

vi.mock("next/server", () => ({
  NextResponse: {
    next: vi.fn(() => mocks.nextResponse),
    json: mocks.jsonResponse,
    redirect: vi.fn((url) => ({ status: 307, url: String(url) })),
  },
}));
vi.mock("@/lib/localDb", () => ({ getSettings: mocks.getSettings, validateApiKey: mocks.validateApiKey }));
vi.mock("@/shared/utils/machineId", () => ({ getConsistentMachineId: mocks.getConsistentMachineId }));
vi.mock("@/lib/auth/dashboardSession", () => ({
  verifyDashboardAuthToken: mocks.verifyDashboardAuthToken,
  getDashboardAccount: mocks.getDashboardAccount,
}));

const { proxy } = await import("../../src/dashboardGuard.js");
const { validateNewPassword } = await import("../../src/lib/db/repos/usersRepo.js");
const { checkProviderUrl } = await import("../../src/shared/utils/ssrfGuard.js");

function request(pathname, { token = "session", method = "GET", headers = {} } = {}) {
  return {
    nextUrl: { pathname, method, searchParams: new URL(`http://router.test${pathname}`).searchParams },
    method,
    headers: new Headers(headers),
    cookies: { get: vi.fn((name) => (name === "auth_token" && token ? { value: token } : undefined)) },
    url: `http://router.test${pathname}`,
  };
}

const USER = { id: "u1", role: "user", isActive: true, mustChangePassword: false };
const ADMIN = { id: "a1", role: "admin", isActive: true, mustChangePassword: false };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSettings.mockResolvedValue({ requireLogin: true });
  mocks.validateApiKey.mockResolvedValue(false);
  mocks.getConsistentMachineId.mockResolvedValue("cli-token");
  mocks.verifyDashboardAuthToken.mockResolvedValue(true);
  mocks.getDashboardAccount.mockResolvedValue(USER);
});

describe("guard: routes that were open to regular accounts or anonymous callers", () => {
  it("requires an API key for the root /systemone rewrite", async () => {
    const res = await proxy(request("/systemone", { token: null, method: "POST" }));
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Valid API key required");
  });

  it("makes claude-reset administrator-only", async () => {
    const res = await proxy(request("/api/usage/conn-1/claude-reset", { method: "POST" }));
    expect(res.status).toBe(403);
    mocks.getDashboardAccount.mockResolvedValue(ADMIN);
    expect(await proxy(request("/api/usage/conn-1/claude-reset", { method: "POST" }))).toBe(mocks.nextResponse);
  });

  it("makes the OIDC test probe administrator-only", async () => {
    const res = await proxy(request("/api/auth/oidc/test", { method: "POST" }));
    expect(res.status).toBe(403);
  });

  it("keeps the regular OIDC login flow public", async () => {
    mocks.getDashboardAccount.mockResolvedValue(null);
    expect(await proxy(request("/api/auth/oidc/start", { token: null }))).toBe(mocks.nextResponse);
  });
});

describe("guard: server-side forced password change", () => {
  beforeEach(() => {
    mocks.getDashboardAccount.mockResolvedValue({ ...ADMIN, mustChangePassword: true });
  });

  it("blocks control-plane APIs until the password is changed", async () => {
    const res = await proxy(request("/api/providers"));
    expect(res.status).toBe(403);
    expect(res.body.mustChangePassword).toBe(true);
  });

  it("allows the password-change endpoint itself", async () => {
    expect(await proxy(request("/api/account/password", { method: "PUT" }))).toBe(mocks.nextResponse);
  });

  it("redirects dashboard pages back to login", async () => {
    const res = await proxy(request("/admin/providers"));
    expect(res.status).toBe(307);
    expect(res.url).toContain("/login?mustChange=1");
  });

  it("does not interfere with API-key LLM traffic", async () => {
    mocks.validateApiKey.mockResolvedValue(true);
    const res = await proxy(request("/v1/chat/completions", { method: "POST", headers: { authorization: "Bearer sk-x" } }));
    expect(res).toBe(mocks.nextResponse);
  });

  it("lets accounts without the flag through", async () => {
    mocks.getDashboardAccount.mockResolvedValue(ADMIN);
    expect(await proxy(request("/api/providers"))).toBe(mocks.nextResponse);
  });
});

describe("password policy", () => {
  it("rejects short and common passwords", () => {
    expect(validateNewPassword("abc12")).toMatch(/8-128/);
    expect(validateNewPassword("12345678")).toMatch(/too common/);
    expect(validateNewPassword("Admin123")).toMatch(/too common/);
  });

  it("rejects a password equal to the username", () => {
    expect(validateNewPassword("operator01", { username: "Operator01" })).toMatch(/username/);
  });

  it("accepts a reasonable password", () => {
    expect(validateNewPassword("juston123")).toBeNull();
    expect(validateNewPassword("c0rrect-horse-battery")).toBeNull();
  });
});

describe("provider URL SSRF check", () => {
  afterEach(() => { delete process.env.ALLOW_PRIVATE_PROVIDER_URLS; });

  it("rejects loopback, private, metadata and non-http targets", async () => {
    expect(await checkProviderUrl("http://127.0.0.1:20128/api/auth/reset-password")).toMatch(/Blocked URL/);
    expect(await checkProviderUrl("http://172.17.0.1:8787/v1")).toMatch(/Blocked URL/);
    expect(await checkProviderUrl("http://169.254.169.254/latest/meta-data")).toMatch(/Blocked URL/);
    expect(await checkProviderUrl("file:///etc/passwd")).toMatch(/http or https/);
  });

  it("accepts public literal addresses and empty values", async () => {
    expect(await checkProviderUrl("https://1.1.1.1/v1")).toBeNull();
    expect(await checkProviderUrl("")).toBeNull();
    expect(await checkProviderUrl(undefined)).toBeNull();
  });

  it("can be opted out for deliberate LAN upstreams", async () => {
    process.env.ALLOW_PRIVATE_PROVIDER_URLS = "true";
    expect(await checkProviderUrl("http://127.0.0.1:11434/v1")).toBeNull();
  });
});
