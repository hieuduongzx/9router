import { NextResponse } from "next/server";
import { getSettings, validateApiKey } from "@/lib/localDb";
import { getConsistentMachineId } from "@/shared/utils/machineId";
import { getDashboardAccount, verifyDashboardAuthToken } from "@/lib/auth/dashboardSession";
import { hasTrustedPeerHeaders } from "@/lib/auth/trustedPeer";

const CLI_TOKEN_HEADER = "x-9r-cli-token";
const CLI_TOKEN_SALT = "9r-cli-auth";

let cachedCliToken = null;
async function getCliToken() {
  if (!cachedCliToken) cachedCliToken = await getConsistentMachineId(CLI_TOKEN_SALT);
  return cachedCliToken;
}

export async function hasValidCliToken(request) {
  const token = request.headers.get(CLI_TOKEN_HEADER);
  if (!token) return false;
  return token === await getCliToken();
}

// Public API paths — no auth required (LLM API has its own key auth inside handler).
const PUBLIC_API_PATHS = [
  "/api/health",
  "/api/init",
  "/api/locale",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
  "/api/auth/status",
  "/api/auth/oidc",
  "/api/auth/saml",
  "/api/version",
  "/api/settings/require-login",
  "/api/catalog/models",
  // Aggregate model leaderboard — no user-identifying data leaves the server.
  "/api/ranking/models",
  "/api/payments/sepay/ipn",
];

// Public top-level prefixes (LLM API endpoints with their own API key auth).
// Keep root-level rewrites here too: middleware runs before Next.js rewrites.
const PUBLIC_PREFIXES = ["/v1", "/v1beta", "/api/v1", "/api/v1beta", "/codex", "/responses", "/systemone"];

// Always require JWT token regardless of requireLogin setting
const ALWAYS_PROTECTED = [
  "/api/shutdown",
  "/api/settings/database",
  "/api/version/shutdown",
  "/api/version/update",
  "/api/oauth/cursor/auto-import",
  "/api/oauth/kiro/auto-import",
  "/api/oauth/zed/auto-import",
  "/api/oauth/minimax-code/lease",
  "/api/oauth/minimax-code-global/lease",
];

// Require auth, but allow through if requireLogin is disabled
const PROTECTED_API_PATHS = [
  "/api/settings",
  "/api/keys",
  "/api/providers",
  "/api/provider-nodes",
  "/api/proxy-pools",
  "/api/combos",
  "/api/models",
  "/api/usage",
  "/api/oauth",
  "/api/cloud",
  "/api/media-providers",
  "/api/pricing",
  "/api/tags",
  "/api/cli-tools",
  "/api/mcp",
  "/api/translator",
];

// Control-plane APIs expose provider credentials, host configuration, or
// cross-account observability. Account users only receive their own keys and
// aggregated usage through the explicitly unlisted account-safe endpoints.
const ADMIN_API_PREFIXES = [
  "/api/settings",
  "/api/providers",
  "/api/provider-nodes",
  "/api/proxy-pools",
  "/api/combos",
  "/api/models",
  "/api/oauth",
  "/api/cloud",
  "/api/media-providers",
  "/api/pricing",
  "/api/tags",
  "/api/cli-tools",
  "/api/mcp",
  "/api/translator",
  "/api/users",
  "/api/headroom",
  "/api/pxpipe",
  "/api/shutdown",
  "/api/version/update",
  "/api/version/shutdown",
  // Server-side fetch of an arbitrary issuer + token endpoint (SSRF / stored-secret probe).
  "/api/auth/oidc/test",
];

const ADMIN_USAGE_PREFIXES = [
  "/api/usage/logs",
  "/api/usage/request-logs",
  "/api/usage/stream",
  "/api/usage/history",
  "/api/usage/system",
  "/api/usage/breakdown",
];

const ACCOUNT_SAFE_USAGE_PATHS = new Set([
  "/api/usage/chart",
  "/api/usage/keys",
  "/api/usage/providers",
  "/api/usage/request-details",
  "/api/usage/stats",
]);

const ACCOUNT_DASHBOARD_PATHS = [
  "/dashboard/api-keys",
  "/dashboard/usage",
  "/dashboard/models",
  "/dashboard/account",
  "/dashboard/token-saver",
  "/dashboard/billing",
  "/dashboard/logs",
  "/dashboard/playground",
];

/**
 * Where an administrator belongs when they ask for an admin-only page under the
 * user prefix.
 *
 * Nearly every page under `src/app/(admin)/admin/*` is a re-export of its
 * `(dashboard)` twin, and those shared components link to `/dashboard/...`
 * literals. One click on "Manage" inside /admin/activity therefore left the
 * admin route group: the rail swapped to the user one and the shell looked like
 * it had switched itself. Redirecting here fixes every such link at once and
 * keeps the invariant server-side — the shell you see is the route group you are
 * in, and nothing but the identity menu changes it.
 *
 * `exact` entries have no child routes under `(admin)`; the rest carry their
 * sub-path across (`/dashboard/providers/anthropic` → `/admin/providers/anthropic`).
 */
const ADMIN_SHELL_ROUTES = [
  { from: "/dashboard/activity", to: "/admin/activity", exact: true },
  { from: "/dashboard/basic-chat", to: "/admin/basic-chat", exact: true },
  { from: "/dashboard/combos", to: "/admin/router", exact: true },
  { from: "/dashboard/console-log", to: "/admin/console-log", exact: true },
  { from: "/dashboard/endpoint", to: "/admin/endpoint", exact: true },
  { from: "/dashboard/mitm", to: "/admin/mitm", exact: true },
  { from: "/dashboard/proxy-pools", to: "/admin/proxy-pools", exact: true },
  { from: "/dashboard/pxpipe", to: "/admin/pxpipe", exact: true },
  { from: "/dashboard/quota", to: "/admin/quota", exact: true },
  { from: "/dashboard/settings", to: "/admin/settings", exact: true },
  { from: "/dashboard/settings/pricing", to: "/admin/settings/pricing", exact: true },
  { from: "/dashboard/skills", to: "/admin/skills", exact: true },
  { from: "/dashboard/translator", to: "/admin/translator", exact: true },
  { from: "/dashboard/cli-tools", to: "/admin/cli-tools" },
  { from: "/dashboard/media-providers", to: "/admin/media-providers" },
  { from: "/dashboard/providers", to: "/admin/providers" },
  { from: "/dashboard/users", to: "/admin/users" },
];

function adminShellPathFor(pathname) {
  for (const { from, to, exact } of ADMIN_SHELL_ROUTES) {
    if (pathname === from || pathname === `${from}/`) return to;
    if (!exact && pathname.startsWith(`${from}/`)) return `${to}${pathname.slice(from.length)}`;
  }
  return null;
}

// Read-only status/health probes under admin-only API prefixes that any signed-in
// account may read (token-saver page). They never mutate host state.
const ACCOUNT_SAFE_READ_API_PATHS = [
  "/api/headroom/status",
  "/api/headroom/extras",
  "/api/pxpipe/status",
  "/api/pxpipe/health",
  "/api/pxpipe/logs",
  "/api/pxpipe/stats",
];

// Routes that spawn child processes or read host secrets — restrict to localhost.
const LOCAL_ONLY_PATHS = [
  "/api/cli-tools/cowork-settings",
  "/api/cli-tools/antigravity-mitm",
  "/api/mcp/",
  "/api/oauth/cursor/auto-import",
  "/api/oauth/kiro/auto-import",
  "/api/oauth/zed/auto-import",
  "/api/oauth/minimax-code/lease",
  "/api/oauth/minimax-code-global/lease",
  "/api/auth/reset-password",
  "/api/headroom/start",
  "/api/headroom/stop",
  "/api/headroom/proxy",
];

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

// Accepts a Host header, a URL hostname or a raw socket address. Splitting on the first
// colon only works for IPv4 and would reduce every IPv6 form to "", so a dual-stack
// listener handing back ::ffff:127.0.0.1 would not read as loopback.
function isLoopbackHostname(h) {
  if (!h) return false;
  let name = String(h).trim().toLowerCase();
  if (name.startsWith("[")) {
    const end = name.indexOf("]");
    if (end === -1) return false;
    name = name.slice(1, end);
  } else if (name.indexOf(":") !== -1 && name.indexOf(":") === name.lastIndexOf(":")) {
    name = name.slice(0, name.indexOf(":"));
  }
  if (name.startsWith("::ffff:")) name = name.slice(7);
  return LOOPBACK_HOSTS.has(name);
}

function isLoopbackPeer(request) {
  if (hasTrustedPeerHeaders(request)) {
    return isLoopbackHostname(request.headers.get("x-9r-real-ip"));
  }
  // Bare `next dev` forks its server, so the wrapper never loads and no peer address
  // reaches us. Host is spoofable, so this stays confined to development.
  if (process.env.NODE_ENV === "development") {
    return isLoopbackHostname(request.headers.get("host"));
  }
  return false;
}

export function isLocalRequest(request) {
  // Stamped by custom-server.js when forwarding headers exist: request came through
  // a reverse proxy, so the loopback socket is the proxy hop, not the end-user.
  if (request.headers.get("x-9r-via-proxy")) return false;
  if (!isLoopbackPeer(request)) return false;
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (!isLoopbackHostname(new URL(origin).hostname)) return false;
    } catch { return false; }
  }
  return true;
}

function isPublicLlmApi(pathname) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function extractApiKey(request) {
  const authHeader = request.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) return authHeader.slice(7);
  const apiKeyHeader = request.headers.get("x-api-key");
  if (apiKeyHeader) return apiKeyHeader;
  const googleApiKeyHeader = request.headers.get("x-goog-api-key");
  if (googleApiKeyHeader) return googleApiKeyHeader;
  return request.nextUrl.searchParams?.get("key") || null;
}

async function hasValidApiKey(request) {
  const apiKey = extractApiKey(request);
  if (!apiKey) return false;
  return await validateApiKey(apiKey);
}

async function canAccessPublicLlmApi(request) {
  return await hasValidApiKey(request);
}

async function canAccessLocalOnlyRoute(request) {
  if (await hasValidCliToken(request)) return true;
  // Browser on host: loopback Host + Origin (blocks remote requests/CSRF) + auth.
  if (isLocalRequest(request) && await isAuthenticated(request)) return true;
  return false;
}

async function hasValidToken(request) {
  const token = request.cookies.get("auth_token")?.value;
  return await verifyDashboardAuthToken(token);
}

// Read settings directly from DB to avoid self-fetch deadlock in proxy
async function loadSettings() {
  try {
    return await getSettings();
  } catch {
    return null;
  }
}

async function isAuthenticated(request) {
  if (await hasValidToken(request)) return true;
  const settings = await loadSettings();
  if (settings && settings.requireLogin === false) return true;
  return false;
}

function matchesPathPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function requiresAdminApi(request) {
  const { pathname, method } = request.nextUrl;
  const normalizedPathname = pathname.split("?", 1)[0];
  // Read-only status probes stay readable by any authenticated account.
  // /api/pxpipe/health is a pure read (the client probes it via GET or POST);
  // everything else in the set is GET-only — the mutating POST/DELETE variants
  // (extras install/uninstall, start/stop/restart) remain administrator-only.
  if (ACCOUNT_SAFE_READ_API_PATHS.some((prefix) => pathname === prefix)) {
    if (method === "GET" || prefixSafeForAnyMethod(pathname)) return false;
  }
  return ADMIN_API_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix))
    || ADMIN_USAGE_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix))
    || (/^\/api\/usage\/[^/]+\/?$/.test(normalizedPathname)
      && !ACCOUNT_SAFE_USAGE_PATHS.has(normalizedPathname.replace(/\/$/, "")))
    || /^\/api\/usage\/[^/]+\/(?:codex-reset-credits|claude-reset)(?:\/|$)/.test(pathname);
}

function prefixSafeForAnyMethod(pathname) {
  return pathname === "/api/pxpipe/health";
}

function isAccountDashboardPath(pathname) {
  if (pathname === "/dashboard" || pathname === "/dashboard/") return true;
  return ACCOUNT_DASHBOARD_PATHS.some((prefix) => matchesPathPrefix(pathname, prefix));
}

async function isAdminRequest(request) {
  if (await hasValidCliToken(request)) return true;
  const account = await getDashboardAccount(request);
  return account?.role === "admin";
}

function isPublicApi(pathname) {
  if (isPublicLlmApi(pathname)) return true;
  return PUBLIC_API_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

// Shared with src/proxy.js — the mimo login branch must respect dashboard auth.
export { isAuthenticated };

export const __test__ = {
  isLocalRequest,
  isPublicLlmApi,
  extractApiKey,
  canAccessPublicLlmApi,
  canAccessLocalOnlyRoute,
};

// While an account still carries a temporary/reset password, its session may only
// change that password or sign out. Enforced here (server-side) — the login page
// prompt alone is bypassable by calling the APIs directly.
const PASSWORD_CHANGE_ALLOWED_PATHS = [
  "/api/account/password",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/status",
  "/login",
];

async function mustChangePasswordResponse(request) {
  const { pathname } = request.nextUrl;
  if (!request.cookies.get("auth_token")?.value) return null;
  const guarded = pathname.startsWith("/api/") || pathname.startsWith("/dashboard") || pathname.startsWith("/admin");
  if (!guarded || isPublicLlmApi(pathname)) return null;
  if (PASSWORD_CHANGE_ALLOWED_PATHS.some((p) => matchesPathPrefix(pathname, p))) return null;
  const account = await getDashboardAccount(request);
  if (!account?.mustChangePassword) return null;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Password change required before continuing.", mustChangePassword: true },
      { status: 403 },
    );
  }
  return NextResponse.redirect(new URL("/login?mustChange=1", request.url));
}

/** To the sign-in page, which returns to the page asked for. It accepts only this app's console paths. */
function signIn(request) {
  const asked = new URL(request.url);
  asked.searchParams.delete("_rsc"); // Next's own marker on in-app navigation
  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${asked.pathname}${asked.search}`);
  return NextResponse.redirect(login);
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;

  const passwordGate = await mustChangePasswordResponse(request);
  if (passwordGate) return passwordGate;

  // Local-only gate for spawn-capable / host-secret routes.
  if (LOCAL_ONLY_PATHS.some((p) => pathname.startsWith(p))) {
    if (!(await canAccessLocalOnlyRoute(request))) {
      return NextResponse.json({ error: "Local only: CLI token required" }, { status: 403 });
    }
  }

  // Control-plane and cross-account observability endpoints are administrator-only.
  if (pathname.startsWith("/api/") && requiresAdminApi(request)) {
    if (await isAdminRequest(request)) return NextResponse.next();
    return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  }

  // Always protected - require valid JWT or local CLI token (machineId-based)
  if (ALWAYS_PROTECTED.some((p) => pathname.startsWith(p))) {
    if (await hasValidCliToken(request) || await hasValidToken(request))
      return NextResponse.next();
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isPublicLlmApi(pathname)) {
    if (await canAccessPublicLlmApi(request)) return NextResponse.next();
    return NextResponse.json({ error: "Valid API key required" }, { status: 401 });
  }


  // Deny-by-default for /api/* — public allow-list bypasses, everything else requires auth.
  if (pathname.startsWith("/api/")) {
    if (isPublicApi(pathname)) return NextResponse.next();
    if (await hasValidCliToken(request) || await isAuthenticated(request))
      return NextResponse.next();
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Protect all dashboard routes
  if (pathname.startsWith("/dashboard")) {
    let requireLogin = true;

    try {
      const settings = await loadSettings();
      if (settings) requireLogin = settings.requireLogin !== false;
    } catch {
      // On error, keep the secure default.
    }

    // Non-admin accounts are confined to account-owned keys, usage, models,
    // and account security. A valid user session is required for every other
    // dashboard route even when legacy password protection is disabled.
    if (!isAccountDashboardPath(pathname)) {
      const account = await getDashboardAccount(request);
      if (account?.role === "admin") {
        // An admin-only page belongs to the admin shell. Send the administrator
        // to its /admin twin rather than rendering it inside the user rail.
        const adminPath = adminShellPathFor(pathname);
        if (adminPath) {
          // Built from request.url so the query survives the hop.
          const target = new URL(request.url);
          target.pathname = adminPath;
          return NextResponse.redirect(target);
        }
        return NextResponse.next();
      }
      if (account) return NextResponse.redirect(new URL("/dashboard", request.url));
      return signIn(request);
    }

    // If login is disabled, retain legacy access to account-safe pages only.
    if (!requireLogin) return NextResponse.next();

    // Verify JWT token.
    const token = request.cookies.get("auth_token")?.value;
    if (token) {
      if (await verifyDashboardAuthToken(token)) return NextResponse.next();
      return signIn(request);
    }

    return signIn(request);
  }

  // Admin pages need an administrator session whatever `requireLogin` says:
  // turning it off opens nothing here, and must not lock administrators out of
  // the setting that turns it back on.
  if (pathname.startsWith("/admin")) {
    // Verify JWT token and admin role
    const token = request.cookies.get("auth_token")?.value;
    if (token) {
      if (await verifyDashboardAuthToken(token)) {
        const account = await getDashboardAccount(request);
        if (account?.role === "admin") return NextResponse.next();
        // Non-admin user trying to access admin routes
        return NextResponse.redirect(new URL("/dashboard", request.url));
      }
      return signIn(request);
    }

    return signIn(request);
  }

  // Public product home stays at /. Authenticated users open /dashboard from the nav.
  // Do not auto-redirect "/" → /dashboard.

  return NextResponse.next();
}
