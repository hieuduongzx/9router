import { NextResponse } from "next/server";

import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { getApiKeyPeriodUsage, getApiKeys } from "@/lib/db/index.js";
import { getUserSettings, updateUserSettings } from "@/lib/db/repos/userSettingsRepo";
import { normalizeSpendAlerts, validateSpendAlerts } from "@/shared/utils/spendAlerts";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** What the account's own keys spent since the first of the month, in USD. */
async function monthSpend(userId) {
  const keys = await getApiKeys(userId);
  const usage = await Promise.all(keys.map((key) => getApiKeyPeriodUsage(key.key, "monthly")));
  return usage.reduce((sum, row) => sum + (Number(row.cost) || 0), 0);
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
