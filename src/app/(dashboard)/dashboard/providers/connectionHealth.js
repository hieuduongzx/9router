import { getErrorCode } from "@/shared/utils";

const LOCK_PREFIX = "modelLock_";

/** Cooldowns still running, soonest first. `__all` means the whole connection. */
export function getActiveLocks(connection, now) {
  return Object.entries(connection)
    .filter(([key, value]) => key.startsWith(LOCK_PREFIX) && value && new Date(value).getTime() > now)
    .map(([key, until]) => ({ model: key.slice(LOCK_PREFIX.length) || "__all", until }))
    .sort((a, b) => new Date(a.until) - new Date(b.until));
}

export function hasLocks(connection) {
  return Object.entries(connection).some(([key, value]) => key.startsWith(LOCK_PREFIX) && value);
}

/** `variant` is a Badge variant; `tone` groups connections for the provider summary. */
export function getConnectionState(connection, now) {
  if (connection.isActive === false) return { tone: "off", label: "Off", variant: "secondary" };
  const cooling = getActiveLocks(connection, now).length > 0;
  switch (connection.testStatus) {
    case "active":
    case "success":
      return { tone: "ok", label: "Active", variant: "success" };
    case "unavailable":
      // The gateway leaves "unavailable" behind after the cooldown ends; the account is usable again.
      return cooling
        ? { tone: "error", label: "Cooling down", variant: "warning" }
        : { tone: "ok", label: "Active", variant: "success" };
    case "expired":
      return { tone: "error", label: "Sign-in expired", variant: "error" };
    case "error":
    case "failed":
    case "invalid":
      return { tone: "error", label: "Error", variant: "error" };
    default:
      return { tone: "unknown", label: "Not tested", variant: "secondary" };
  }
}

const ERROR_TYPE_LABELS = {
  runtime_error: "Runtime error",
  upstream_auth_error: "Sign-in rejected",
  auth_missing: "Missing credential",
  token_refresh_failed: "Token refresh failed",
  token_expired: "Token expired",
  upstream_rate_limited: "Rate limited",
  upstream_unavailable: "Provider unavailable",
  network_error: "Network error",
};

function codeLabel(code) {
  const status = Number(code);
  if (!Number.isFinite(status) || status < 400) return null;
  if (status === 401 || status === 403) return "Sign-in rejected";
  if (status === 429) return "Rate limited";
  if (status >= 500) return "Provider unavailable";
  return `HTTP ${status}`;
}

/** A few words for a table cell; the full message goes in the title. */
export function describeError(connection) {
  if (!connection) return null;
  const known = ERROR_TYPE_LABELS[connection.lastErrorType] || codeLabel(connection.errorCode);
  if (known) return known;
  const message = connection.lastError || "";
  const fromMessage = codeLabel(getErrorCode(message));
  if (fromMessage) return fromMessage;
  if (/runtime|not runnable|not installed/i.test(message)) return "Runtime error";
  if (/invalid api key|token invalid|revoked|unauthorized/i.test(message)) return "Sign-in rejected";
  return "Error";
}

/** Connections of one provider, rolled up. `allDisabled`/`hasActiveConnection` feed utils.js. */
export function getProviderStats(connections, now) {
  const states = connections.map((connection) => ({ connection, state: getConnectionState(connection, now) }));
  const failing = states
    .filter(({ state }) => state.tone === "error")
    .map(({ connection }) => connection)
    .sort((a, b) => new Date(b.lastErrorAt || 0) - new Date(a.lastErrorAt || 0));
  const on = connections.filter((connection) => connection.isActive !== false).length;
  return {
    total: connections.length,
    on,
    connected: states.filter(({ state }) => state.tone === "ok").length,
    error: failing.length,
    latestError: failing[0] || null,
    allDisabled: connections.length > 0 && on === 0,
    hasActiveConnection: on > 0,
  };
}

export function summariseStats(stats) {
  if (stats.total === 0) return { label: "No connection", variant: "secondary" };
  if (stats.allDisabled) return { label: "Off", variant: "secondary" };
  if (stats.error > 0 && stats.error >= stats.on) return { label: "Failing", variant: "error" };
  if (stats.error > 0) return { label: "Partly failing", variant: "warning" };
  if (stats.connected > 0) return { label: "Active", variant: "success" };
  return { label: "Not tested", variant: "secondary" };
}

const AUTH_LABELS = {
  oauth: "OAuth",
  cookie: "Cookie",
  "mcode-lease": "Desktop lease",
  apikey: "API key",
  api_key: "API key",
};

export function authTypeLabel(connection, isOAuth) {
  return AUTH_LABELS[connection.authType] || (isOAuth ? "OAuth" : "API key");
}

export function connectionName(connection, isOAuth) {
  return connection.name?.trim()
    || connection.email?.trim()
    || connection.displayName?.trim()
    || `${authTypeLabel(connection, isOAuth)} account`;
}

/** A second identifier, only when it says something the name doesn't. */
export function connectionSubtitle(connection) {
  const name = connection.name?.trim();
  if (!name) return null;
  return [connection.email?.trim(), connection.displayName?.trim()].find((value) => value && value !== name) || null;
}
