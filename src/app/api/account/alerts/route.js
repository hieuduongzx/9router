import { NextResponse } from "next/server";

import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { getAccountCharges, getApiKeys } from "@/lib/db/index.js";
import { getUserSettings, updateUserSettings } from "@/lib/db/repos/userSettingsRepo";
import { limitPeriodBounds } from "@/shared/utils/keyLimits";
import { normalizeSpendAlerts, validateSpendAlerts } from "@/shared/utils/spendAlerts";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** What the account's own keys took from its balance since the first of the month, in USD. */
async function monthSpend(userId) {
  const keys = await getApiKeys(userId);
  return getAccountCharges(keys.map((key) => key.key), limitPeriodBounds("monthly").start);
}

async function present(userId, alerts) {
  return { ...alerts, monthSpendUsd: alerts.monthlyBudgetCents ? await monthSpend(userId) : null };
}

export async function GET(request) {
  try {
    const account = await getDashboardAccount(request);
    if (!account?.id) return reply({ error: "Account login required" }, 403);
    const settings = await getUserSettings(account.id);
    return reply(await present(account.id, normalizeSpendAlerts(settings.spendAlerts)));
  } catch (error) {
    console.error("[API] Failed to read spend alerts:", error);
    return reply({ error: "Your spend alerts did not load" }, 500);
  }
}

export async function PUT(request) {
  try {
    const account = await getDashboardAccount(request);
    if (!account?.id) return reply({ error: "Account login required" }, 403);
    const checked = validateSpendAlerts(await request.json().catch(() => null));
    if (!checked.ok) return reply({ error: checked.error }, 400);
    await updateUserSettings(account.id, { spendAlerts: checked.value });
    return reply(await present(account.id, checked.value));
  } catch (error) {
    console.error("[API] Failed to save spend alerts:", error);
    return reply({ error: "Your spend alerts were not saved" }, 500);
  }
}
