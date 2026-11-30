import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSettings } from "@/lib/localDb";
import { createUser, USER_ROLES } from "@/lib/db/repos/usersRepo";
import { setDashboardAuthCookie } from "@/lib/auth/dashboardSession";
import { isOidcConfigured } from "@/lib/auth/oidc";
import { isSamlConfigured } from "@/lib/auth/saml.js";
import { getClientIp } from "@/lib/auth/loginLimiter";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Throwaway signups were the attacker's foothold (2026-11): cap per-IP account
// creation and refuse reserved / disposable mail domains.
const REGISTRATIONS_PER_IP = 3;
const REGISTRATION_WINDOW_MS = 24 * 60 * 60 * 1000;
const registrationsByIp = new Map(); // ip -> number[] (timestamps)

const BLOCKED_EMAIL_DOMAINS = new Set([
  "example.com", "example.net", "example.org", "mailinator.com", "yopmail.com", "guerrillamail.com",
  "sharklasers.com", "10minutemail.com", "tempmail.com", "temp-mail.org", "trashmail.com", "dispostable.com",
  "getnada.com", "maildrop.cc", "mailnesia.com", "throwawaymail.com", "fakeinbox.com",
]);

function isBlockedEmail(email) {
  const domain = String(email || "").trim().toLowerCase().split("@")[1] || "";
  if (!domain) return false;
  if (/\.(invalid|test|example|localhost|local)$/.test(domain)) return true;
  return BLOCKED_EMAIL_DOMAINS.has(domain);
}

function registrationQuotaExceeded(ip) {
  const cutoff = Date.now() - REGISTRATION_WINDOW_MS;
  const recent = (registrationsByIp.get(ip) || []).filter((t) => t > cutoff);
  registrationsByIp.set(ip, recent);
  return recent.length >= REGISTRATIONS_PER_IP;
}

function noteRegistration(ip) {
  const list = registrationsByIp.get(ip) || [];
  list.push(Date.now());
  registrationsByIp.set(ip, list);
}

export async function POST(request) {
  try {
    const settings = await getSettings();
    if (settings.registrationEnabled === false) {
      return NextResponse.json({ error: "Account registration is currently closed." }, { status: 403, headers: NO_STORE_HEADERS });
    }
    const ip = getClientIp(request);
    if (registrationQuotaExceeded(ip)) {
      return NextResponse.json({ error: "Too many accounts created from this network. Try again later." }, { status: 429, headers: NO_STORE_HEADERS });
    }
    const authMode = settings.authMode || "password";
    const ssoType = settings.ssoType || (authMode === "saml" ? "saml" : "oidc");
    const ssoOnlyConfigured = (authMode === "oidc" && isOidcConfigured(settings))
      || (authMode === "saml" && isSamlConfigured(settings))
      || (authMode === "sso" && (
        ssoType === "saml" ? isSamlConfigured(settings) : isOidcConfigured(settings)
      ));
    if (ssoOnlyConfigured) {
      return NextResponse.json({ error: "Account registration is disabled while SSO-only login is active." }, { status: 403 });
    }

    const body = await request.json();
    if (isBlockedEmail(body?.email)) {
      return NextResponse.json({ error: "Please use a real, permanent email address." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const signupCreditCents = Number.isSafeInteger(settings.signupCreditCents)
      ? Math.max(0, settings.signupCreditCents)
      : 0;
    const user = await createUser({
      username: body?.username,
      email: body?.email,
      password: body?.password,
      role: USER_ROLES.USER,
      initialCreditCents: signupCreditCents,
    });
    noteRegistration(ip);

    const cookieStore = await cookies();
    await setDashboardAuthCookie(cookieStore, request, {
      userId: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      authType: "account",
    }, { remember: body?.rememberMe === true });

    return NextResponse.json({ success: true, user }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (error) {
    const duplicate = ["USERNAME_EXISTS", "EMAIL_EXISTS", "ACCOUNT_EXISTS"].includes(error?.code);
    return NextResponse.json(
      { error: error?.message || "Registration failed." },
      { status: duplicate ? 409 : 400, headers: NO_STORE_HEADERS }
    );
  }
}
