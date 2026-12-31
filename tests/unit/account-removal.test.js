import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The signed-in account is the only thing faked; the rules run on a real database.
const session = vi.hoisted(() => ({ account: null }));
vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAccount: vi.fn(async () => session.account) }));

const originalDataDir = process.env.DATA_DIR;
let tempDir;
let db;
let userRoute;
let keyRoute;
let admin;
let serial = 0;

const context = (params) => ({ params: Promise.resolve(params) });
const remove = (id) => userRoute.DELETE(new Request("http://localhost/api/users/x", { method: "DELETE" }), context({ id }));
const patchKey = (id, keyId, body) =>
  keyRoute.PATCH(new Request("http://localhost/api/users/x/keys/y", { method: "PATCH", body: JSON.stringify(body) }), context({ id, keyId }));
const deleteKey = (id, keyId) =>
  keyRoute.DELETE(new Request("http://localhost/api/users/x/keys/y", { method: "DELETE" }), context({ id, keyId }));

const make = (overrides = {}) => {
  serial += 1;
  return db.createUser({ username: `person${serial}`, email: `person${serial}@example.test`, password: "a-long-Passw0rd", ...overrides });
};

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-account-removal-"));
  process.env.DATA_DIR = tempDir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
  userRoute = await import("@/app/api/users/[id]/route.js");
  keyRoute = await import("@/app/api/users/[id]/keys/[keyId]/route.js");
  admin = (await db.listUsers()).find((user) => user.role === "admin") || await make({ role: "admin" });
});

beforeEach(() => {
  session.account = admin;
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

describe("removing an account", () => {
  it("deletes the account with its keys and credit history, and nobody else's", async () => {
    const target = await make({ initialCreditCents: 500 });
    const other = await make({ initialCreditCents: 700 });
    await db.createApiKey("Laptop", "machine", target.id);
    await db.createApiKey("Server", "machine", other.id);

    const response = await remove(target.id);

    expect(response.status).toBe(200);
    expect(await db.getUserById(target.id)).toBeNull();
    expect(await db.getApiKeys(target.id)).toHaveLength(0);
    expect((await db.listCreditLedger(target.id)).entries).toHaveLength(0);
    expect((await db.getUserById(other.id)).creditCents).toBe(700);
    expect(await db.getApiKeys(other.id)).toHaveLength(1);
  });

  it("refuses your own account", async () => {
    const response = await remove(admin.id);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("You cannot delete your own account.");
    expect(await db.getUserById(admin.id)).not.toBeNull();
  });

  it("removes another administrator, but never the last active one", async () => {
    const second = await make({ role: "admin" });
    expect((await remove(second.id)).status).toBe(200);
    // Someone suspended between signing in and deleting would otherwise empty the panel.
    session.account = { id: "gone", role: "admin" };
    const response = await remove(admin.id);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("At least one active administrator is required.");
    expect(await db.getUserById(admin.id)).not.toBeNull();
  });

  it("answers 404 for an account that is already gone", async () => {
    const target = await make();
    await remove(target.id);
    expect((await remove(target.id)).status).toBe(404);
  });

  it.each([["a user", { id: "someone", role: "user" }], ["nobody signed in", null]])("refuses %s", async (_label, account) => {
    const target = await make();
    session.account = account;
    expect((await remove(target.id)).status).toBe(403);
    expect(await db.getUserById(target.id)).not.toBeNull();
  });
});

describe("turning an account's key off", () => {
  it("disables and enables the key of that account only", async () => {
    const owner = await make();
    const other = await make();
    const key = await db.createApiKey("Laptop", "machine", owner.id);

    expect((await patchKey(other.id, key.id, { isActive: false })).status).toBe(404);
    expect((await db.getApiKeyById(key.id)).isActive).toBe(true);

    const response = await patchKey(owner.id, key.id, { isActive: false });
    expect(response.status).toBe(200);
    // The secret is not needed to flip the switch, so it is not sent back.
    expect(await response.json()).toEqual({ key: { id: key.id, name: "Laptop", isActive: false } });
    expect((await db.getApiKeyById(key.id)).isActive).toBe(false);

    await patchKey(owner.id, key.id, { isActive: true });
    expect((await db.getApiKeyById(key.id)).isActive).toBe(true);
  });

  it("refuses people who are not administrators, and anything but a boolean", async () => {
    const owner = await make();
    const key = await db.createApiKey("Laptop", "machine", owner.id);
    expect((await patchKey(owner.id, key.id, { isActive: "no" })).status).toBe(400);
    session.account = { id: owner.id, role: "user" };
    expect((await patchKey(owner.id, key.id, { isActive: false })).status).toBe(403);
    expect((await db.getApiKeyById(key.id)).isActive).toBe(true);
  });
});

describe("deleting an account's key", () => {
  it("deletes the key of that account only, once", async () => {
    const owner = await make();
    const other = await make();
    const key = await db.createApiKey("Laptop", "machine", owner.id);
    const kept = await db.createApiKey("Server", "machine", owner.id);

    expect((await deleteKey(other.id, key.id)).status).toBe(404);
    expect((await deleteKey(undefined, key.id)).status).toBe(404);
    expect(await db.getApiKeyById(key.id)).not.toBeNull();

    expect((await deleteKey(owner.id, key.id)).status).toBe(200);
    expect(await db.validateApiKey(key.key)).toBe(false);
    expect((await db.getApiKeys(owner.id)).map(({ id }) => id)).toEqual([kept.id]);
    expect((await deleteKey(owner.id, key.id)).status).toBe(404);
  });

  it.each([["a user", { id: "someone", role: "user" }], ["nobody signed in", null]])("refuses %s", async (_label, account) => {
    const owner = await make();
    const key = await db.createApiKey("Laptop", "machine", owner.id);
    session.account = account;
    expect((await deleteKey(owner.id, key.id)).status).toBe(403);
    expect(await db.getApiKeyById(key.id)).not.toBeNull();
  });
});
