import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSettings } from "@/lib/localDb";
import { getHeadroomStatus } from "@/lib/headroom/detect";
import { getManagedPid } from "@/lib/headroom/process";
import { getDashboardAuthSession } from "@/lib/auth/dashboardSession";
import { getUserTokenSaverSettings } from "@/lib/db/repos/userSettingsRepo";
import { getUserById } from "@/lib/db/repos/usersRepo";
import { resolveHeadroomUrl } from "@/lib/tokenSaver/headroomUrl";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getSettings();
    // Only an administrator's own address is probed; anyone else gets the server-wide one.
    const cookieStore = await cookies();
    const session = await getDashboardAuthSession(cookieStore.get("auth_token")?.value);
    const prefs = session?.userId ? await getUserTokenSaverSettings(session.userId) : null;
    const account = session?.userId ? await getUserById(session.userId) : null;
    const url = resolveHeadroomUrl({ role: account?.role, prefs, settings });
    const status = await getHeadroomStatus(url);
    const managedPid = getManagedPid();
    return NextResponse.json({ ...status, url, managedPid });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
