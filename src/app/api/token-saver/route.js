import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDashboardAuthSession } from "@/lib/auth/dashboardSession";
import { getUserById } from "@/lib/db/repos/usersRepo";
import {
  DEFAULT_USER_TOKEN_SAVER_SETTINGS,
  getUserTokenSaverSettings,
  updateUserSettings,
} from "@/lib/db/repos/userSettingsRepo";
import { getSettings, updateSettings } from "@/lib/db/index.js";
import { isHttpUrl, resolveHeadroomUrl } from "@/lib/tokenSaver/headroomUrl";
import { normalizePromptConfig, validatePromptConfig } from "@/lib/tokenSaver/promptConfig";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

async function requireAccount() {
  const cookieStore = await cookies();
  const session = await getDashboardAuthSession(cookieStore.get("auth_token")?.value);
  if (!session?.userId) return null;
  return await getUserById(session.userId);
}

// Only token-saver preference keys may be mass-assigned; everything else stays
// host-wide (admin-managed) and is rejected here. headroomUrl is an address the
// server calls, so it is dropped unless an administrator sends it.
function sanitizeTokenSaverPatch(body, role) {
  const patch = {};
  for (const key of Object.keys(DEFAULT_USER_TOKEN_SAVER_SETTINGS)) {
    if (key === "headroomUrl" && role !== "admin") continue;
    if (Object.prototype.hasOwnProperty.call(body || {}, key)) {
      patch[key] = body[key];
    }
  }
  return patch;
}

async function present(account, prefs) {
  if (account.role !== "admin") {
    const { headroomUrl: _hidden, ...rest } = prefs;
    return rest;
  }
  return { ...prefs, headroomUrl: resolveHeadroomUrl({ role: account.role, prefs, settings: await getSettings() }) };
}

export async function GET() {
  try {
    const account = await requireAccount();
    if (!account) {
      return NextResponse.json({ error: "Account login required." }, { status: 401, headers: NO_STORE_HEADERS });
    }
    const settings = await getUserTokenSaverSettings(account.id);
    return NextResponse.json(await present(account, settings), { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.log("Error getting token saver settings:", error);
    return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function PATCH(request) {
  try {
    const account = await requireAccount();
    if (!account) {
      return NextResponse.json({ error: "Account login required." }, { status: 401, headers: NO_STORE_HEADERS });
    }
    const body = await request.json().catch(() => ({}));
    const patch = sanitizeTokenSaverPatch(body, account.role);
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No token saver settings to update." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (patch.customPromptConfig != null) {
      const error = validatePromptConfig(patch.customPromptConfig);
      if (error) return NextResponse.json({ error }, { status: 400, headers: NO_STORE_HEADERS });
      patch.customPromptConfig = normalizePromptConfig(patch.customPromptConfig);
    }
    if (patch.customPrompt !== undefined && typeof patch.customPrompt !== "string") {
      return NextResponse.json({ error: "Invalid custom prompt." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (patch.headroomUrl !== undefined && !isHttpUrl(patch.headroomUrl)) {
      return NextResponse.json({ error: "Enter a full address that starts with http:// or https://." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const settings = await updateUserSettings(account.id, patch);
    // Every other account, and the start/stop controls, use the server-wide address.
    if (patch.headroomUrl !== undefined) await updateSettings({ headroomUrl: patch.headroomUrl });
    return NextResponse.json(await present(account, settings), { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.log("Error updating token saver settings:", error);
    return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
