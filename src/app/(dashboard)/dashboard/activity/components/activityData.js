import { requestListUrl } from "@/shared/utils/requestLinks";
import { providerLabel } from "@/shared/utils/providerLabel";

const FAILING = new Set(["error", "expired", "unavailable"]);
const HEALTHY = new Set(["active", "success"]);

/** Order also ranks the list: what needs a person comes first. */
export const CONNECTION_STATES = {
  failing: { rank: 0, label: "Failing", dot: "bg-destructive", text: "text-destructive" },
  unchecked: { rank: 1, label: "Not checked", dot: "bg-muted-foreground", text: "text-muted-foreground" },
  healthy: { rank: 2, label: "Healthy", dot: "bg-success", text: "text-foreground" },
  disabled: { rank: 3, label: "Off", dot: "bg-input", text: "text-muted-foreground" },
};

/**
 * Same rule as the Providers page and `summarizeProviderHealth`: `unavailable`
 * only counts while a model cooldown (`modelLock_*`) is still running.
 */
export function connectionState(connection, now = Date.now()) {
  if (connection.isActive === false) return "disabled";
  const coolingDown = Object.entries(connection).some(
    ([key, value]) => key.startsWith("modelLock_") && value && new Date(value).getTime() > now,
  );
  const status = connection.testStatus === "unavailable" && !coolingDown ? "active" : connection.testStatus;
  if (FAILING.has(status)) return "failing";
  return HEALTHY.has(status) ? "healthy" : "unchecked";
}

/** Upstream errors are stored as `[401]: {json body}`; the sentence inside the body is the useful part. */
export function errorText(raw) {
  const text = String(raw || "");
  const message = text.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
  if (!message) return text;
  const status = text.match(/^\[(\d{3})\]/)?.[1];
  return [status, message.replace(/\\n/g, " ").replace(/\\(.)/g, "$1")].filter(Boolean).join(" ");
}

const laterOf = (a, b) => (!a || (b && new Date(b) > new Date(a)) ? b : a);

/** Every connection with its health and the traffic it carried, plus deleted ones that still have traffic. */
export function accountRows(connections, byAccount, nodeNames) {
  const usage = new Map();
  for (const item of Object.values(byAccount || {})) {
    const row = usage.get(item.connectionId) || { name: item.accountName, provider: item.provider, requests: 0, tokens: 0, cost: 0, lastUsed: null };
    row.requests += item.requests || 0;
    row.tokens += (item.promptTokens || 0) + (item.completionTokens || 0);
    row.cost += item.cost || 0;
    row.lastUsed = laterOf(row.lastUsed, item.lastUsed);
    usage.set(item.connectionId, row);
  }
  const rows = connections.map((connection) => {
    const used = usage.get(connection.id);
    usage.delete(connection.id);
    const providerName = providerLabel(connection.provider, nodeNames);
    return {
      id: connection.id,
      name: connection.name || connection.displayName || connection.email || providerName,
      providerId: connection.provider,
      providerName,
      state: connectionState(connection),
      lastError: errorText(connection.lastError),
      requests: used?.requests || 0,
      tokens: used?.tokens || 0,
      cost: used?.cost || 0,
      lastUsed: used?.lastUsed || null,
    };
  });
  const removed = [...usage].map(([id, row]) => ({ ...row, id, providerId: "", providerName: row.provider, state: "disabled", removed: true, lastError: "" }));
  return [...rows, ...removed].sort((a, b) => CONNECTION_STATES[a.state].rank - CONNECTION_STATES[b.state].rank || b.requests - a.requests);
}

export function providerRows(byProvider, accounts, nodeNames) {
  const failing = new Map();
  for (const account of accounts) {
    if (account.state === "failing") failing.set(account.providerId, (failing.get(account.providerId) || 0) + 1);
  }
  return Object.entries(byProvider || {})
    .map(([key, item]) => {
      const id = item.providerId || key;
      return {
        id,
        name: providerLabel(id, nodeNames),
        failing: failing.get(id) || 0,
        requests: item.requests || 0,
        tokens: (item.promptTokens || 0) + (item.completionTokens || 0),
        cost: item.cost || 0,
        lastUsed: item.lastUsed,
      };
    })
    .sort((a, b) => b.requests - a.requests);
}

/** Request logs name the owner; the account filter needs the id. */
const OWNER_SENTINELS = { "Local / system": "__local__", "Unassigned key": "__unassigned__" };

/**
 * Failed requests grouped by model or by account, largest group first. Errors and
 * rate limits stay apart: a row opens exactly the requests it counted.
 */
export function failureClusters(logs, groupBy, users = []) {
  const userIds = new Map(users.map((user) => [user.username, user.id]));
  const clusters = new Map();
  for (const log of logs) {
    const byModel = groupBy === "model";
    const status = log.rateLimited ? "rate_limited" : "error";
    const key = `${status}|${byModel ? `${log.model}|${log.provider}` : log.username}`;
    let cluster = clusters.get(key);
    if (!cluster) {
      cluster = {
        key,
        title: byModel ? log.model : log.username,
        detail: byModel ? log.providerName : log.email,
        params: {
          status,
          ...(byModel
            ? { model: log.model, provider: log.provider }
            : { userId: OWNER_SENTINELS[log.username] || userIds.get(log.username) || "" }),
        },
        rateLimited: Boolean(log.rateLimited),
        count: 0,
        last: null,
      };
      clusters.set(key, cluster);
    }
    cluster.count += 1;
    cluster.last = laterOf(cluster.last, log.timestamp);
  }
  return [...clusters.values()].sort((a, b) => b.count - a.count);
}

/** A link to the requests behind a figure; filters without a value are left out. */
export function requestsHref(period, params) {
  return requestListUrl(true, period, Object.fromEntries(Object.entries(params).filter(([, value]) => value)));
}
