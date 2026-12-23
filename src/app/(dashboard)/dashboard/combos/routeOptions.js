import { AI_PROVIDERS, resolveProviderId } from "@/shared/constants/providers";
import { describeMember, memberHealth } from "@/shared/utils/memberHealth";
import { comboRoutedModels } from "open-sse/services/comboMembers.js";
import { DEFAULT_SYSTEMONE_ROUTER_MODEL } from "open-sse/services/systemoneRouter.js";

export { DEFAULT_SYSTEMONE_ROUTER_MODEL };

export const ROUTE_NAME_REGEX = /^[a-zA-Z0-9_.\-]+$/;

export const STRATEGIES = [
  { value: "fallback", label: "Fallback", description: "Tries members from top to bottom until one answers." },
  { value: "round-robin", label: "Round robin", description: "Members take turns going first. If one fails, the rest are tried in order." },
  { value: "smart", label: "Smart router", description: "A small router model picks the best member. If it can't decide, members are tried in order." },
  { value: "fusion", label: "Fusion", description: "Asks every member at once, then a judge model writes one answer." },
];

export const strategyMeta = (value) => STRATEGIES.find((item) => item.value === value) || STRATEGIES[0];

/** The strategy a route runs with: its own setting, or the default for all routes. */
export const effectiveStrategy = (saved, defaultStrategy) => saved?.fallbackStrategy || defaultStrategy || "fallback";

/** Publishing needs a brand and at least one member that is switched on; the server enforces it too. */
export const isPublishable = (route) =>
  Boolean(String(route?.modelProvider || "").trim()) && comboRoutedModels(route).length > 0;

/** A keyless router provider works out of the box; anything else needs an active account. */
export function routerModelStatus(routerModel, connections) {
  const model = routerModel?.trim() || DEFAULT_SYSTEMONE_ROUTER_MODEL;
  const slash = model.indexOf("/");
  const providerId = resolveProviderId(slash < 0 ? model : model.slice(0, slash));
  const ready =
    Boolean(AI_PROVIDERS[providerId]?.noAuth) ||
    (connections || []).some((item) => item.provider === providerId && item.isActive !== false);
  return { ready, providerId, name: AI_PROVIDERS[providerId]?.name || providerId };
}

/** Members in the order they are tried, each with its upstream and current health. */
export function describeRoute(route, context) {
  const members = comboRoutedModels(route).map((member) => ({
    member,
    info: describeMember(member, context),
    health: memberHealth(member, context),
  }));
  return { members, problem: members.find((item) => item.health && !item.health.ready) || null };
}

/** Turns one probe result into the text a member row shows. */
export function testResultView(result) {
  if (!result) return null;
  if (result.state === "pending") return { busy: true, tone: "muted", label: "Testing" };
  if (result.state === "success") {
    return { tone: "success", label: result.latencyMs != null ? `Passed in ${result.latencyMs} ms` : "Passed" };
  }
  if (result.state === "skipped") return { tone: "muted", label: "Not reached" };
  return { tone: "error", label: `Failed: ${String(result.error || "no answer").slice(0, 200)}` };
}
