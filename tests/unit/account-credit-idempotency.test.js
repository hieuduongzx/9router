// A credit change whose answer was lost is sent again. It must count once.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ account: null }));
vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAccount: vi.fn(async () => session.account) }));

const KEY = "0b9f1c52-6f0e-4a53-9c1e-2f7d0a5f4e11";
const originalDataDir = process.env.DATA_DIR;
let tempDir;
let db;
let route;
let admin;
let target;
let serial = 0;

const make = (overrides = {}) => {
  serial += 1;
  return db.createUser({ username: `person${serial}`, email: `person${serial}@example.test`, password: "a-long-Passw0rd", ...overrides });
};
const patch = async (id, body) => {
  const request = new Request("http://localhost/api/users/x", { method: "PATCH", body: JSON.stringify(body) });
  const response = await route.PATCH(request, { params: Promise.resolve({ id }) });
  return { status: response.status, body: await response.json() };
};
const balance = async (id) => (await db.getUserById(id)).creditCents;
const entries = async (id) => (await db.listCreditLedger(id)).entries.filter((entry) => entry.source === "admin_dashboard");

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-credit-once-"));
  process.env.DATA_DIR = tempDir;
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
  route = await import("@/app/api/users/[id]/route.js");
  admin = await make({ role: "admin" });
});

beforeEach(async () => {
  session.account = admin;
  target = await make({ initialCreditCents: 500 });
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

describe("a credit adjustment with an idempotency key", () => {
  it("counts once when the same call arrives twice", async () => {
    const first = await patch(target.id, { creditAdjustmentCents: 1000, idempotencyKey: KEY });
    const second = await patch(target.id, { creditAdjustmentCents: 1000, idempotencyKey: KEY });

    expect(first).toMatchObject({ status: 200, body: { user: { creditCents: 1500 } } });
    expect(first.body).not.toHaveProperty("alreadyAppliedCents");
    expect(second).toMatchObject({ status: 200, body: { user: { id: target.id, creditCents: 1500 }, alreadyAppliedCents: 1000 } });
    expect(second.body.user).not.toHaveProperty("alreadyAppliedCents");
    expect(await entries(target.id)).toHaveLength(1);
  });

  it("counts once when both calls are in flight together", async () => {
    const answers = await Promise.all([1, 2, 3].map(() => patch(target.id, { creditAdjustmentCents: 1000, idempotencyKey: KEY })));
    expect(answers.every(({ status }) => status === 200)).toBe(true);
    expect(await balance(target.id)).toBe(1500);
    expect(await entries(target.id)).toHaveLength(1);
  });

  it("ignores a repeat with another amount and says what was applied", async () => {
    await patch(target.id, { creditAdjustmentCents: 1000, idempotencyKey: KEY });
    const repeat = await patch(target.id, { creditAdjustmentCents: 2500, idempotencyKey: KEY });
    expect(repeat).toMatchObject({ status: 200, body: { user: { creditCents: 1500 }, alreadyAppliedCents: 1000 } });
    expect(await balance(target.id)).toBe(1500);
  });

  it("answers a repeated deduction that emptied the balance, with the balance as it is now", async () => {
    await patch(target.id, { creditAdjustmentCents: -500, idempotencyKey: KEY });
    expect((await patch(target.id, { creditAdjustmentCents: -500, idempotencyKey: KEY })).body.user.creditCents).toBe(0);
    await patch(target.id, { creditAdjustmentCents: 300 });
    expect((await patch(target.id, { creditAdjustmentCents: -500, idempotencyKey: KEY })).body.user.creditCents).toBe(300);
  });

  it("frees the key when the first call was refused", async () => {
    expect((await patch(target.id, { creditAdjustmentCents: -501, idempotencyKey: KEY })).status).toBe(400);
    expect((await patch(target.id, { creditAdjustmentCents: -500, idempotencyKey: KEY })).body.user.creditCents).toBe(0);
  });

  it("keeps accounts, keys and calls without a key apart", async () => {
    const other = await make({ initialCreditCents: 0 });
    await patch(target.id, { creditAdjustmentCents: 100, idempotencyKey: KEY });
    await patch(other.id, { creditAdjustmentCents: 100, idempotencyKey: KEY });
    await patch(target.id, { creditAdjustmentCents: 100, idempotencyKey: `${KEY}-2` });
    await patch(target.id, { creditAdjustmentCents: 100 });
    await patch(target.id, { creditAdjustmentCents: 100 });
    expect(await balance(other.id)).toBe(100);
    expect(await balance(target.id)).toBe(900);
  });

  it.each([["too short", "abc"], ["too long", "a".repeat(65)], ["odd characters", "abcdefgh ijklmnop'"], ["a number", 1234567890123456], ["null", null]])("refuses a key that is %s", async (_label, idempotencyKey) => {
    expect((await patch(target.id, { creditAdjustmentCents: 100, idempotencyKey })).status).toBe(400);
    expect(await balance(target.id)).toBe(500);
  });

  it("refuses a key on any other change, and everyone but administrators", async () => {
    expect((await patch(target.id, { creditBalanceCents: 100, idempotencyKey: KEY })).status).toBe(400);
    session.account = { id: target.id, role: "user" };
    expect((await patch(target.id, { creditAdjustmentCents: 100, idempotencyKey: KEY })).status).toBe(403);
    expect(await balance(target.id)).toBe(500);
  });
});
