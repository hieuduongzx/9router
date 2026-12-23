import { NextResponse } from "next/server";
import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { getApiKeys, getUserById, listCreditLedger, publicUser } from "@/lib/db/index.js";
import { getUsageStats } from "@/lib/usageDb";
import { USAGE_PERIOD_VALUES } from "@/shared/constants/usagePeriods";

// Derived from the shared dropdown list so the accounts pages cannot offer a
// range this endpoint would silently downgrade to the default.
const VALID_PERIODS = new Set(USAGE_PERIOD_VALUES);
const LEDGER_LIMIT = 25;

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const account = await getDashboardAccount(request);
  if (!account || account.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  }

  const { id } = await params;
  const user = await getUserById(id);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const requestedPeriod = searchParams.get("period") || "30d";
  const period = VALID_PERIODS.has(requestedPeriod) ? requestedPeriod : "30d";
  const apiKeys = await getApiKeys(id);
  const [stats, ledger] = await Promise.all([
    getUsageStats(period, { apiKeyFilter: apiKeys.map((key) => key.key) }),
    // Per-request spend already appears in the usage panels below. Keep this
    // ledger aligned with the "Credit history" label: top-ups and adjustments.
    listCreditLedger(id, { limit: LEDGER_LIMIT, includeUsage: false }),
  ]);

  return NextResponse.json({
    user: publicUser(user),
    period,
    // Usage per key comes from /api/usage/keys, which matches on the full key.
    apiKeys: apiKeys.map(({ id: keyId, key, name, isActive, createdAt }) => ({
      id: keyId,
      key,
      name,
      isActive,
      createdAt,
    })),
    ledger,
    stats,
  });
}
