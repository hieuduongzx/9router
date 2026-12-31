import { NextResponse } from "next/server";
import { getUsageBreakdown } from "@/lib/usageDb";
import { getDashboardAccount } from "@/lib/auth/dashboardSession";

const VALID_PERIODS = new Set(["today", "5m", "15m", "1h", "6h", "12h", "24h", "3d", "7d", "14d", "30d", "60d", "all"]);
const VALID_TYPES = new Set(["user", "model", "provider"]);
const MAX_ID_LENGTH = 300;

export const dynamic = "force-dynamic";

/**
 * GET /api/usage/breakdown (admin)
 * Query: type (user | model | provider), id, period, and for a model `provider`, the id of
 * the provider that served it. An empty model or provider selects requests that recorded none.
 */
export async function GET(request) {
  try {
    const account = await getDashboardAccount(request);
    if (account?.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const id = searchParams.get("id");
    const provider = searchParams.get("provider");
    const period = searchParams.get("period") || "24h";
    if (!VALID_TYPES.has(type)) return NextResponse.json({ error: "Invalid type" }, { status: 400 });
    if (id === null || id.length > MAX_ID_LENGTH || (type === "user" && !id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }
    if (type === "model" && (provider === null || provider.length > MAX_ID_LENGTH)) {
      return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
    }
    if (!VALID_PERIODS.has(period)) return NextResponse.json({ error: "Invalid period" }, { status: 400 });

    const breakdown = await getUsageBreakdown({ type, id, provider: provider || "" }, period);
    if (!breakdown) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    return NextResponse.json(breakdown);
  } catch (error) {
    console.error("[API] Failed to get usage breakdown:", error);
    return NextResponse.json({ error: "Failed to fetch usage breakdown" }, { status: 500 });
  }
}
