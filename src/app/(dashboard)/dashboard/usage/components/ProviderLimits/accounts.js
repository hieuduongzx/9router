import { AI_PROVIDERS } from "@/shared/constants/providers";
import { getScheduleSlotLabels } from "@/shared/services/quotaPingSchedule";
import {
  formatResetTime,
  getConnectionLabel,
  getEarliestQuotaResetTime,
  getRemainingPercentage,
  sortVisibleConnections,
} from "./utils";

/** At or below this share left, an account counts as running low. Matches where the meter turns to a warning. */
export const LOW_REMAINING = 20;

export const SORT_OPTIONS = [
  { value: "urgent", label: "Least left first" },
  { value: "reset", label: "Resets soonest" },
  { value: "most-left", label: "Most left first" },
  { value: "provider", label: "By provider" },
];

export const AUTO_PING_SETTINGS_KEYS = {
  claude: "claudeAutoPing",
  codex: "codexAutoPing",
};

// Values come from the Kiro connect flows: builder-id/idc (device code),
// google/github (social), imported (refresh-token paste), api_key (headless).
const KIRO_METHOD_LABELS = {
  "builder-id": "AWS Builder ID",
  idc: "IAM Identity Center",
  google: "Google",
  github: "GitHub",
  imported: "Imported token",
  api_key: "API key",
};

const FAILED_TESTS = new Set(["error", "expired", "unavailable"]);

export function providerLabel(providerId) {
  return AI_PROVIDERS[providerId]?.name || providerId;
}

export function isEnabled(connection) {
  return connection.isActive ?? true;
}

export function lastTestFailed(connection) {
  return FAILED_TESTS.has(connection.testStatus);
}

// Region is stored for builder-id/idc/api_key flows; social and imported flows
// omit it, so fall back to the region segment of the profileArn
// (arn:aws:codewhisperer:<region>:...).
function kiroRegion(connection) {
  const region = connection.providerSpecificData?.region;
  if (region) return region;
  const arn = connection.providerSpecificData?.profileArn;
  return (typeof arn === "string" ? arn.split(":")[3] : "") || "";
}

/** Short facts under the account name that differ per provider. */
export function accountDetails(connection) {
  if (connection.provider !== "kiro") return [];
  const method = connection.providerSpecificData?.authMethod;
  return [
    KIRO_METHOD_LABELS[method] || (connection.authType === "api_key" ? "API key" : "OAuth"),
    kiroRegion(connection),
  ].filter(Boolean);
}

/**
 * How one limit reads: `measured` has a share left, `uncapped` only a used
 * figure (the provider reported no ceiling), `unlimited` and `balance` have no
 * window at all.
 */
export function limitKind(quota) {
  if (quota.unlimited === true) return "unlimited";
  if (quota.isCreditBalance === true) return "balance";
  const reported = [quota.percentage, quota.remaining, quota.remainingPercentage].some((value) => value !== undefined);
  return quota.total > 0 || reported ? "measured" : "uncapped";
}

/** Share left, 0-100, or null when the row has no ceiling to run into. */
export function limitRemaining(quota) {
  const kind = limitKind(quota);
  if (kind === "measured") return Math.min(100, getRemainingPercentage(quota));
  if (kind === "balance") return quota.total > 0 ? null : 0;
  return null;
}

/**
 * True when the provider refused the stored credential. Providers answer that in a sentence
 * rather than a status, so this reads the sentence.
 */
export function credentialRefused(entry, error) {
  const text = `${entry?.message || ""} ${error || ""}`;
  if (/temporarily/i.test(text)) return false;
  return /\b40[13]\b|authentication failed|unauthori[sz]ed|(token|key|session|sign-in)[^.]{0,20}(expired|invalid|revoked)|(expired|invalid|revoked)[^.]{0,20}(token|key|session|credential)/i.test(text);
}

/** The tightest limit decides how urgent an account is. */
export function accountRemaining(quotas = []) {
  const shares = quotas.map(limitRemaining).filter((value) => value !== null);
  return shares.length ? Math.min(...shares) : null;
}

/** Limits a provider really reported; some parsers add a placeholder row for an error message. */
export function reportedLimits(entry) {
  return (entry?.quotas || []).filter((quota) => !(quota.message && !quota.total));
}

export function sortAccounts(connections, quotaData, mode) {
  if (mode === "provider") return sortVisibleConnections(connections, quotaData, false, "all", "default");
  if (mode === "reset") return sortVisibleConnections(connections, quotaData, true, "all", "default");
  const share = new Map(connections.map((connection) => [connection.id, accountRemaining(quotaData[connection.id]?.quotas)]));
  const direction = mode === "most-left" ? -1 : 1;
  return [...connections].sort((a, b) => {
    // Turned-off accounts take no traffic, so they never outrank one in use.
    if (isEnabled(a) !== isEnabled(b)) return isEnabled(a) ? -1 : 1;
    const left = share.get(a.id);
    const right = share.get(b.id);
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    if (left !== right) return direction * (left - right);
    return (getConnectionLabel(a) || "").localeCompare(getConnectionLabel(b) || "");
  });
}

/** The three figures above the list. */
export function summarize(connections, quotaData, errors) {
  const now = Date.now();
  const lowIds = new Set();
  const unreadIds = new Set();
  let nextReset = null;
  for (const connection of connections) {
    if (!isEnabled(connection)) continue;
    const entry = quotaData[connection.id];
    const quotas = reportedLimits(entry);
    if (errors[connection.id] || (entry && quotas.length === 0)) unreadIds.add(connection.id);
    const remaining = accountRemaining(quotas);
    if (remaining === null || remaining > LOW_REMAINING) continue;
    lowIds.add(connection.id);
    const resetAt = getEarliestQuotaResetTime(quotas.filter((quota) => (limitRemaining(quota) ?? 100) <= LOW_REMAINING));
    if (Number.isFinite(resetAt) && resetAt > now && (!nextReset || resetAt < nextReset.resetAt)) nextReset = { resetAt, connection };
  }
  return { lowIds, unreadIds, nextReset };
}

/** "Today, 4:00 PM" for a tooltip beside the countdown. */
export function formatResetMoment(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** `{ label, value }` for the reset column; `value` is empty when words say it all. */
export function describeReset(quota) {
  if (quota.emptyMessage) return { label: quota.emptyMessage, value: "" };
  if (quota.neverExpires) return { label: "Never expires", value: "" };
  const countdown = formatResetTime(quota.resetAt);
  if (countdown === "-") return { label: quota.resetAt ? "Reset due" : "", value: "" };
  // Bonus packs set recurring:false: their date is a hard expiry, not a refill.
  return { label: quota.recurring === false ? "Expires in" : "Resets in", value: countdown };
}

export function autoPingSummary(connection, configs) {
  if (!AUTO_PING_SETTINGS_KEYS[connection.provider] || connection.authType !== "oauth") return null;
  const config = configs[connection.provider] || {};
  const schedule = config.schedules?.[connection.id];
  return {
    reactive: config.connections?.[connection.id] === true,
    schedule: schedule?.enabled === true ? getScheduleSlotLabels(schedule).join(" / ") || "on" : "",
  };
}

export function resetCredits(connection, entry) {
  const credits = entry?.raw?.resetCredits;
  if (connection.provider !== "codex" && !(connection.provider === "claude" && credits)) return null;
  const count = Number(credits?.availableCount);
  return { count: Number.isFinite(count) ? Math.max(0, count) : 0, credits };
}

const CLAUDE_RESET_LIMIT_NAMES = {
  five_hour: "session",
  seven_day: "weekly",
  seven_day_overage_included: "weekly",
  seven_day_opus: "Opus weekly",
  seven_day_sonnet: "Sonnet weekly",
};

export function formatClaudeResetClears(clears) {
  const names = [...new Set((clears || []).map((clear) => CLAUDE_RESET_LIMIT_NAMES[clear]).filter(Boolean))];
  return names.length ? `${names.join(" + ")} limits` : "limits";
}

export function claudeGrantStatus(grant) {
  if (grant.resetsLeft <= 0) return "Used";
  if (grant.paused) return "Paused";
  if (grant.endsAt && new Date(grant.endsAt).getTime() <= Date.now()) return "Expired";
  if (grant.usableNow) return "Usable now";
  if (grant.startsAt && new Date(grant.startsAt).getTime() > Date.now()) return "Not started";
  return grant.useRequiresLimit ? "Only at the limit" : "Unavailable";
}

export function formatCreditDate(value) {
  if (!value) return "Not set";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not set";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTimeRemaining(value) {
  if (!value) return "Not set";
  const diffMs = new Date(value).getTime() - Date.now();
  if (!Number.isFinite(diffMs)) return "Not set";
  if (diffMs <= 0) return "Expired";
  const totalHours = Math.ceil(diffMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return days > 0 ? `${days}d ${hours}h` : `${hours}h`;
}
