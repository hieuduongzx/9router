import { summarizeProviderHealth } from "@/shared/utils/providerHealth";
import { providerLabel } from "@/shared/utils/providerLabel";

/** Under this many cents an account is about to be refused. */
const LOW_BALANCE_CENTS = 100;
/** One failed request is noise; this many for one model in the period is a pattern. */
const FAILING_MODEL_MIN = 3;
const NAMES_SHOWN = 3;

const usd = (cents) => `$${((cents || 0) / 100).toFixed(2)}`;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function nameList(names) {
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  return names.length > NAMES_SHOWN ? `${shown} and ${names.length - NAMES_SHOWN} more` : shown;
}

function connectionItems(connections, now) {
  if (connections.length === 0) {
    return [{ id: "no-connections", tone: "error", title: "No provider is connected", detail: "Every request fails until you add a connection.", href: "/admin/providers", action: "Add a provider" }];
  }
  const items = [];
  for (const connection of connections) {
    if (connection.isActive === false) continue;
    const provider = providerLabel(connection.provider);
    const name = connection.name || connection.email;
    const href = `/admin/providers/${encodeURIComponent(connection.provider)}`;
    if (summarizeProviderHealth([connection]).errors > 0) {
      items.push({
        id: `connection-${connection.id}`,
        tone: "error",
        title: name && name !== provider ? `${provider}: ${name} is not working` : `${provider} is not working`,
        detail: String(connection.lastError || "The last check failed.").slice(0, 160),
        href,
        action: "Fix connection",
      });
      continue;
    }
    const paused = Object.entries(connection)
      .filter(([key, value]) => key.startsWith("modelLock_") && value && new Date(value).getTime() > now)
      .map(([key]) => key.slice("modelLock_".length));
    if (paused.length) {
      items.push({
        id: `paused-${connection.id}`,
        tone: "warning",
        title: `${plural(paused.length, "model is", "models are")} paused on ${provider}`,
        detail: `${nameList(paused)}. The provider refused recent requests; they resume on their own.`,
        href,
        action: "View connection",
      });
    }
  }
  return items;
}

function accountItems(users) {
  const items = [];
  const admins = users.filter((user) => user.role === "admin" && user.isActive);
  if (admins.length > 0 && admins.every((user) => user.mustChangePassword)) {
    items.push({ id: "password", tone: "error", title: "No administrator has chosen a password", detail: "Whoever knows the default or temporary password controls this server.", href: "/admin/settings?section=security", action: "Change password" });
  }
  // Administrators keep working at a zero balance, and suspended accounts are refused anyway.
  const charged = users.filter((user) => user.role !== "admin" && user.isActive);
  const push = (list, id, tone, one, many, detailOne, detailMany, query) => {
    if (!list.length) return;
    items.push({
      id,
      tone,
      title: list.length === 1 ? one(list[0]) : many(list.length),
      detail: list.length === 1 ? detailOne : `${nameList(list.map((user) => user.username))}. ${detailMany}`,
      href: list.length === 1 ? `/admin/users/${list[0].id}` : `/admin/users?balance=${query}`,
      action: "Add credit",
    });
  };
  push(
    charged.filter((user) => (user.creditCents || 0) <= 0), "empty", "error",
    (user) => `${user.username} has no balance left`, (count) => `${count} accounts have no balance left`,
    "Requests are refused until credit is added.", "Their requests are refused.", "empty",
  );
  push(
    charged.filter((user) => user.creditCents > 0 && user.creditCents < LOW_BALANCE_CENTS), "low", "warning",
    (user) => `${user.username} has ${usd(user.creditCents)} left`, (count) => `${count} accounts have less than ${usd(LOW_BALANCE_CENTS)} left`,
    "Requests are refused once the balance reaches zero.", "Requests are refused at zero.", "low",
  );
  return items;
}

function keyItems(keys) {
  const stopped = keys.filter((key) => key.isActive !== false && (key.limitStatus?.expired || key.limitStatus?.blocked));
  return stopped.map((key) => ({
    id: `key-${key.id}`,
    tone: "warning",
    title: `Your key ${key.name || "without a name"} ${key.limitStatus.expired ? "has expired" : "reached its limit"}`,
    detail: "Requests with it are refused.",
    href: "/admin/api-keys",
    action: "View keys",
  }));
}

function modelItems(failures, period, periodLabel) {
  const byModel = new Map();
  for (const log of failures) {
    if (log.model && log.model !== "-") byModel.set(log.model, (byModel.get(log.model) || 0) + 1);
  }
  return [...byModel]
    .filter(([, count]) => count >= FAILING_MODEL_MIN)
    .sort((a, b) => b[1] - a[1])
    .slice(0, NAMES_SHOWN)
    .map(([model, count]) => ({
      id: `model-${model}`,
      tone: "warning",
      title: `${model} keeps failing`,
      detail: `${count} failed requests, ${periodLabel.toLowerCase()}.`,
      href: `/admin/activity?${new URLSearchParams({ tab: "requests", model, status: "error", period })}`,
      action: "View failures",
    }));
}

/**
 * What an administrator should act on now, worst first. A source that is `null` did not
 * load and is named in `unchecked`, so "all clear" is never claimed for it.
 */
export function buildAttention({ connections, users, keys, failures, period, periodLabel, now = Date.now() }) {
  const items = [
    ...(connections ? connectionItems(connections, now) : []),
    ...(users ? accountItems(users) : []),
    ...(failures ? modelItems(failures, period, periodLabel) : []),
    ...(keys ? keyItems(keys) : []),
  ];
  const unchecked = [
    connections ? "" : "provider connections",
    users ? "" : "account balances",
    failures ? "" : "failed requests",
    keys ? "" : "your API keys",
  ].filter(Boolean);
  return { items: [...items.filter((item) => item.tone === "error"), ...items.filter((item) => item.tone !== "error")], unchecked };
}
