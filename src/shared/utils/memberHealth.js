import { AI_PROVIDERS, resolveProviderId } from "@/shared/constants/providers";
import { getEarliestModelLockUntil, isModelLockActive } from "open-sse/services/accountFallback.js";

const FAILED = new Set(["error", "expired", "failed", "invalid", "unavailable"]);

function splitMember(member) {
  const value = String(member || "");
  const slash = value.indexOf("/");
  return slash < 0 ? { prefix: value, model: "" } : { prefix: value.slice(0, slash), model: value.slice(slash + 1) };
}

/**
 * Resolve a member string ("openai/gpt-5.4", "tavily", or another route's name)
 * to the upstream that serves it. Compatible nodes are matched by their prefix,
 * which only the connection knows.
 */
export function describeMember(member, { connections = [], routeNames } = {}) {
  const { prefix, model } = splitMember(member);
  const providerId = resolveProviderId(prefix);
  const provider = AI_PROVIDERS[providerId];
  if (!model && !provider && routeNames?.has(prefix)) {
    return { title: member, providerName: "Another route", providerId: "", model: "", isRoute: true };
  }
  if (provider) {
    return { title: model || provider.name, providerName: model ? provider.name : "", providerId, model };
  }
  const connection = connections.find(
    (item) => item.provider === prefix || item.providerSpecificData?.prefix === prefix,
  );
  return {
    title: model || member,
    providerName: connection?.name || (model ? prefix : ""),
    providerId: connection?.provider || prefix,
    model,
  };
}

/**
 * Can this member answer right now, judged from the provider accounts behind it.
 * `null` means there is nothing to say (another route, or no data yet).
 */
export function memberHealth(member, context = {}) {
  const info = describeMember(member, context);
  if (info.isRoute) return null;
  const accounts = (context.connections || []).filter((item) => item.provider === info.providerId);
  if (accounts.length === 0) {
    if (AI_PROVIDERS[info.providerId]?.noAuth) return { tone: "success", label: "No account needed", ready: true };
    return { tone: "error", label: "No account connected", ready: false };
  }
  const active = accounts.filter((item) => item.isActive !== false);
  if (active.length === 0) return { tone: "warning", label: "Provider is turned off", ready: false };

  const locked = active.filter((item) => isModelLockActive(item, info.model));
  // "unavailable" is only true while a model lock runs; afterwards the account is back.
  const failed = active.filter(
    (item) => !locked.includes(item) && FAILED.has(item.testStatus) && item.testStatus !== "unavailable",
  );
  const ready = active.length - locked.length - failed.length;
  if (ready === active.length) return { tone: "success", label: "Ready", ready: true };
  if (ready > 0) return { tone: "success", label: `${ready} of ${active.length} accounts ready`, ready: true };
  if (failed.length > 0) {
    const last = failed.find((item) => item.lastError) || failed[0];
    return { tone: "error", label: String(last.lastError || "The account check failed").slice(0, 160), at: last.lastErrorAt || null, ready: false };
  }
  const until = getEarliestModelLockUntil(locked[0]);
  const time = until ? new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  return { tone: "warning", label: time ? `Cooling down until ${time}` : "Cooling down", ready: false };
}
