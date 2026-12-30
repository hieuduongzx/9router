import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSettings, updateSettings } from "@/lib/localDb";
import { applyOutboundProxyEnv } from "@/lib/network/outboundProxy";
import { getDashboardAuthSession } from "@/lib/auth/dashboardSession";
import { getUserById, hasSecureAdminAccount, updateUserPassword, verifyUserPassword } from "@/lib/db/repos/usersRepo";
import { resetComboRotation } from "open-sse/services/combo.js";
import { normalizePromptConfig, validatePromptConfig } from "@/lib/tokenSaver/promptConfig";
import { IMAGE_MODELS } from "@/shared/constants/imageModels";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const SETTINGS_RESPONSE_HEADERS = {
  "Cache-Control": "no-store"
};

// Secrets must never be mass-assigned from request body (CWE-915)
const PROTECTED_SETTING_KEYS = ["password", "mitmSudoEncrypted"];

export async function GET() {
  try {
    const settings = await getSettings();
    const { oidcClientSecret } = settings;
    const safeSettings = { ...settings };
    delete safeSettings.password;
    delete safeSettings.oidcClientSecret;
    const cookieStore = await cookies();
    const session = await getDashboardAuthSession(cookieStore.get("auth_token")?.value);
    const account = session?.userId ? await getUserById(session.userId) : null;
    safeSettings.oidcConfigured = !!(safeSettings.oidcIssuerUrl && safeSettings.oidcClientId && oidcClientSecret);

    const enableRequestLogs = process.env.ENABLE_REQUEST_LOGS === "true";
    const enableTranslator = process.env.ENABLE_TRANSLATOR === "true";

    return NextResponse.json({
      ...safeSettings,
      enableRequestLogs,
      enableTranslator,
      hasPassword: !!account,
      hasSecureAdminAccount: await hasSecureAdminAccount(),
      currentUser: account ? { id: account.id, username: account.username, email: account.email, role: account.role } : null,
    }, { headers: SETTINGS_RESPONSE_HEADERS });
  } catch (error) {
    console.log("Error getting settings:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const body = await request.json();
    const imageIds = body.playgroundImageModels;
    if (imageIds !== undefined && (!Array.isArray(imageIds) || imageIds.length > IMAGE_MODELS.length
      || new Set(imageIds).size !== imageIds.length || imageIds.some((id) => !IMAGE_MODELS.some((model) => model.id === id)))) {
      return NextResponse.json({ error: "Invalid image model selection" }, { status: 400 });
    }
    if (body.customPromptConfig !== undefined) {
      const error = validatePromptConfig(body.customPromptConfig);
      if (error) return NextResponse.json({ error }, { status: 400 });
      body.customPromptConfig = normalizePromptConfig(body.customPromptConfig);
    }
    if ((body.customPromptEnabled !== undefined && typeof body.customPromptEnabled !== "boolean") ||
        (body.customPrompt !== undefined && typeof body.customPrompt !== "string")) {
      return NextResponse.json({ error: "Invalid custom prompt settings" }, { status: 400 });
    }

    // Strip protected secrets before any internal handling sets them
    for (const key of PROTECTED_SETTING_KEYS) delete body[key];

    // Password changes now apply to the signed-in account, never global settings.
    if (body.newPassword) {
      const cookieStore = await cookies();
      const session = await getDashboardAuthSession(cookieStore.get("auth_token")?.value);
      if (!session?.userId) {
        return NextResponse.json({ error: "Account login required to change password." }, { status: 403 });
      }
      if (!body.currentPassword) {
        return NextResponse.json({ error: "Current password required." }, { status: 400 });
      }
      if (!(await verifyUserPassword(session.userId, body.currentPassword))) {
        return NextResponse.json({ error: "Invalid current password." }, { status: 401 });
      }
      try {
        await updateUserPassword(session.userId, body.newPassword);
      } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      delete body.newPassword;
      delete body.currentPassword;
    }

    if (Object.prototype.hasOwnProperty.call(body, "oidcClientSecret")) {
      if (!body.oidcClientSecret || !String(body.oidcClientSecret).trim()) {
        delete body.oidcClientSecret;
      }
    }

    const settings = await updateSettings(body);

    // Apply outbound proxy settings immediately (no restart required)
    if (
      Object.prototype.hasOwnProperty.call(body, "outboundProxyEnabled") ||
      Object.prototype.hasOwnProperty.call(body, "outboundProxyUrl") ||
      Object.prototype.hasOwnProperty.call(body, "outboundNoProxy")
    ) {
      applyOutboundProxyEnv(settings);
    }

    // Invalidate combo rotation state when strategy settings change
    if (
      Object.prototype.hasOwnProperty.call(body, "comboStrategy") ||
      Object.prototype.hasOwnProperty.call(body, "comboStickyRoundRobinLimit") ||
      Object.prototype.hasOwnProperty.call(body, "comboStrategies")
    ) {
      resetComboRotation();
    }

    if (
      Object.prototype.hasOwnProperty.call(body, "claudeAutoPing") ||
      Object.prototype.hasOwnProperty.call(body, "codexAutoPing")
    ) {
      // Keep the scheduler absent when no account opted in; load its provider graph only on demand.
      import("@/shared/services/quotaAutoPing")
        .then(({ configureQuotaAutoPing }) => {
          configureQuotaAutoPing(settings);
        })
        .catch((error) => console.warn("[AutoPing] settings update failed:", error.message));
    }

    const { password, oidcClientSecret, ...safeSettings } = settings;
    safeSettings.oidcConfigured = !!(safeSettings.oidcIssuerUrl && safeSettings.oidcClientId && oidcClientSecret);
    return NextResponse.json(safeSettings, { headers: SETTINGS_RESPONSE_HEADERS });
  } catch (error) {
    console.log("Error updating settings:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
