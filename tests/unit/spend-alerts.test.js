import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ account: null }));
const store = vi.hoisted(() => ({ settings: {}, keys: {}, usage: {} }));

vi.mock("@/lib/auth/dashboardSession", () => ({ getDashboardAccount: vi.fn(async () => session.account) }));
vi.mock("@/lib/db/index.js", async (importOriginal) => {
  const real = await importOriginal();
  // Only replace what the module really exports, so a wrong import still fails here.
  const fakes = {
    getApiKeys: async (owner) => store.keys[owner] || [],
    getAccountCharges: async (keys) => keys.reduce((sum, key) => sum + (store.usage[key]?.cost || 0), 0),
  };
  return { ...real, ...Object.fromEntries(Object.entries(fakes).filter(([name]) => typeof real[name] === "function")) };
});
vi.mock("@/lib/db/repos/userSettingsRepo", () => ({
  getUserSettings: vi.fn(async (id) => store.settings[id] || {}),
  updateUserSettings: vi.fn(async (id, patch) => { store.settings[id] = { ...store.settings[id], ...patch }; }),
}));

const { GET, PUT } = await import("@/app/api/account/alerts/route.js");
const { normalizeSpendAlerts, spendState, validateSpendAlerts } = await import("@/shared/utils/spendAlerts.js");

const put = (body) => PUT(new Request("http://localhost/api/account/alerts", { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }));
const get = () => GET(new Request("http://localhost/api/account/alerts"));

beforeEach(() => {
  session.account = { id: "a", role: "user" };
  store.settings = {};
  store.keys = { a: [{ key: "sk-a1" }, { key: "sk-a2" }], b: [{ key: "sk-b" }] };
  store.usage = { "sk-a1": { cost: 1.5 }, "sk-a2": { cost: 2 }, "sk-b": { cost: 100 } };
});

describe("/api/account/alerts", () => {
  it("refuses a request without an account", async () => {
    session.account = null;
    expect((await get()).status).toBe(403);
    expect((await put({ lowBalanceCents: 1, monthlyBudgetCents: null })).status).toBe(403);
    expect(store.settings).toEqual({});
  });

  it("starts with a low-balance warning and no budget", async () => {
    expect(await (await get()).json()).toEqual({ lowBalanceCents: 200, monthlyBudgetCents: null, monthSpendUsd: null });
  });

  it("saves for the signed-in account only, whatever the body names", async () => {
    const response = await put({ lowBalanceCents: 500, monthlyBudgetCents: 1000, userId: "b" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ lowBalanceCents: 500, monthlyBudgetCents: 1000, monthSpendUsd: 3.5 });
    expect(store.settings).toEqual({ a: { spendAlerts: { lowBalanceCents: 500, monthlyBudgetCents: 1000 } } });
  });

  it.each([[null], [[]], ["not json"], [{}], [{ lowBalanceCents: 0, monthlyBudgetCents: null }], [{ lowBalanceCents: 1.5, monthlyBudgetCents: null }], [{ lowBalanceCents: "5", monthlyBudgetCents: null }], [{ lowBalanceCents: 5, monthlyBudgetCents: 1e12 }]])(
    "refuses %j",
    async (body) => {
      expect((await put(body)).status).toBe(400);
      expect(store.settings).toEqual({});
    },
  );
});

describe("spend alert rules", () => {
  it("replaces unreadable stored values with the defaults", () => {
    expect(normalizeSpendAlerts(null)).toEqual({ lowBalanceCents: 200, monthlyBudgetCents: null });
    expect(normalizeSpendAlerts({ lowBalanceCents: null, monthlyBudgetCents: -1 })).toEqual({ lowBalanceCents: null, monthlyBudgetCents: null });
  });

  it("accepts null as off", () => {
    expect(validateSpendAlerts({ lowBalanceCents: null, monthlyBudgetCents: null }).ok).toBe(true);
  });

  it("reads the balance and the budget separately", () => {
    const alerts = { lowBalanceCents: 200, monthlyBudgetCents: 1000, monthSpendUsd: 10 };
    expect(spendState({ balanceCents: 0, alerts })).toEqual({ balance: "empty", overBudget: true });
    expect(spendState({ balanceCents: 199, alerts: { ...alerts, monthSpendUsd: 9.99 } })).toEqual({ balance: "low", overBudget: false });
    expect(spendState({ balanceCents: 200, alerts: { ...alerts, monthlyBudgetCents: null } })).toEqual({ balance: "ok", overBudget: false });
    expect(spendState({ balanceCents: 0, alerts, isAdmin: true }).balance).toBe("ok");
    expect(spendState({ balanceCents: 5, alerts: null })).toBeNull();
  });
});
