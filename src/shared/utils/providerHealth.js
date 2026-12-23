/**
 * Summarise `/api/providers` connections into the counts the admin shell shows
 * (rail badge on "Providers", the admin dashboard's Provider Health tile).
 *
 * Mirrors the effective-status rule on the Providers page: a connection marked
 * `unavailable` whose model cooldowns (`modelLock_*`) have all expired is
 * serving again, so it counts as active; only one still inside a cooldown, or
 * `error`/`expired`, counts as an error. Disabled connections
 * (`isActive === false`) are counted separately and never as errors.
 */
function effectiveStatus(conn, now) {
  const inCooldown = Object.entries(conn || {}).some(
    ([key, value]) => key.startsWith("modelLock_") && value && new Date(value).getTime() > now,
  );
  return conn?.testStatus === "unavailable" && !inCooldown ? "active" : conn?.testStatus;
}

const ERROR_STATUSES = new Set(["error", "expired", "unavailable"]);
const OK_STATUSES = new Set(["active", "success"]);

export function summarizeProviderHealth(connections) {
  const list = Array.isArray(connections) ? connections : [];
  const now = Date.now();
  const providers = new Set();
  const connectedProviders = new Set();
  let connected = 0;
  let errors = 0;
  let disabled = 0;

  for (const conn of list) {
    if (!conn) continue;
    if (conn.provider) providers.add(conn.provider);
    if (conn.isActive === false) {
      disabled += 1;
      continue;
    }
    const status = effectiveStatus(conn, now);
    if (OK_STATUSES.has(status)) {
      connected += 1;
      if (conn.provider) connectedProviders.add(conn.provider);
    } else if (ERROR_STATUSES.has(status)) {
      errors += 1;
    }
  }

  return {
    total: list.length,
    connected,
    errors,
    disabled,
    providerCount: providers.size,
    connectedProviderCount: connectedProviders.size,
  };
}
