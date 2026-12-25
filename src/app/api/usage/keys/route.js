import { getKeyUsage } from "@/lib/usageDb";
import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { parseUsageQuery } from "../usageQuery";

export const dynamic = "force-dynamic";

/**
 * Usage per API key. Always confined to the signed-in account's own keys;
 * an administrator may ask for every account's with `scope=system`.
 */
export async function GET(request) {
  try {
    const account = await getDashboardAccount(request);
    if (!account) return Response.json({ error: "Account login required" }, { status: 403 });
    const { period, keyId, error } = parseUsageQuery(request);
    if (error) return Response.json({ error }, { status: 400 });

    const systemScope = account.role === "admin"
      && new URL(request.url).searchParams.get("scope") === "system";
    const result = await getKeyUsage(period, keyId, systemScope ? null : account.id, { charged: !systemScope });
    if (keyId !== null && !result.length) {
      return Response.json({ error: "Unknown keyId" }, { status: 404 });
    }
    return Response.json({ period, keys: result });
  } catch (error) {
    console.error("[API] Failed to get key usage:", error);
    return Response.json({ error: "Failed to fetch key usage" }, { status: 500 });
  }
}
