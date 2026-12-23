import {
  AI_PROVIDERS,
  APIKEY_PROVIDERS,
  FREE_PROVIDERS,
  FREE_TIER_PROVIDERS,
  OAUTH_PROVIDERS,
  WEB_COOKIE_PROVIDERS,
  getProviderAlias,
  isAnthropicCompatibleProvider,
  isOpenAICompatibleProvider,
} from "@/shared/constants/providers";
import { getProviderIconSrc } from "@/shared/utils/providerIcon";

// These have their own sign-in dialog, or a server proxy that saves the account itself, so
// the generic OAuthModal cannot refresh an existing connection for them.
const RECONNECT_UNSUPPORTED = new Set([
  "kiro", "cursor", "zed", "gitlab", "codex", "xai", "trae", "windsurf", "xiaomi-mimo",
]);

const OAUTH_LABELS = {
  xai: "Grok Build OAuth",
  "grok-cli": "Grok CLI device login",
  kimi: "Kimi Coding OAuth",
  "opencode-go": "OpenCode Console sign-in",
  "opencode-zen": "OpenCode Console sign-in",
  "opendesign-go": "OpenDesign sign-in",
};

const API_KEY_LABELS = {
  xai: "xAI API key",
  kimi: "Kimi API key",
  qoder: "Access token (PAT)",
  "qoder-cn": "Access token (PAT)",
};

/** Settings key holding the auto-ping config, for the providers whose quota window supports it. */
export const AUTO_PING_SETTINGS_KEYS = { claude: "claudeAutoPing", codex: "codexAutoPing" };

export function nodeInfo(node) {
  const isAnthropic = node.type === "anthropic-compatible";
  return {
    id: node.id,
    name: node.name || (isAnthropic ? "Anthropic-compatible" : "OpenAI-compatible"),
    textIcon: isAnthropic ? "AC" : "OC",
    apiType: node.apiType,
    baseUrl: node.baseUrl,
    type: node.type,
  };
}

function findRegistryInfo(providerId) {
  return OAUTH_PROVIDERS[providerId]
    || APIKEY_PROVIDERS[providerId]
    || FREE_PROVIDERS[providerId]
    || FREE_TIER_PROVIDERS[providerId]
    || WEB_COOKIE_PROVIDERS[providerId]
    || null;
}

/** Which dialect a custom endpoint speaks, in the words the forms use. */
export function endpointDialect(info) {
  if (info?.type === "anthropic-compatible") return { label: "Messages API", path: "messages" };
  if (info?.apiType === "responses") return { label: "Responses API", path: "responses" };
  return { label: "Chat Completions", path: "chat/completions" };
}

export function providerLogoSrc(providerId, info) {
  if (isAnthropicCompatibleProvider(providerId)) return "/providers/anthropic-m.png";
  if (isOpenAICompatibleProvider(providerId)) {
    return info?.apiType === "responses" ? "/providers/oai-r.png" : "/providers/oai-cc.png";
  }
  return getProviderIconSrc(providerId);
}

/** Everything the detail screen derives from a provider id and, for custom endpoints, its node. */
export function getProviderTraits(providerId, node = null) {
  const info = node ? nodeInfo(node) : findRegistryInfo(providerId);
  const authModes = info?.authModes || [];
  const isAnthropic = isAnthropicCompatibleProvider(providerId);
  const isCompatible = isAnthropic || isOpenAICompatibleProvider(providerId);
  const isOAuth = Boolean(OAUTH_PROVIDERS[providerId] || FREE_PROVIDERS[providerId]) || authModes.includes("oauth");
  const supportsApiKey = Boolean(APIKEY_PROVIDERS[providerId]) || authModes.includes("apikey");
  const alias = getProviderAlias(providerId);

  return {
    info,
    isCompatible,
    isAnthropic,
    isOAuth,
    isNoAuth: Boolean(FREE_PROVIDERS[providerId]?.noAuth),
    hasDualAuth: !isCompatible && isOAuth && supportsApiKey,
    supportsReconnect: isOAuth && !RECONNECT_UNSUPPORTED.has(providerId),
    oauthLabel: OAUTH_LABELS[providerId] || "Sign in with OAuth",
    apiKeyLabel: API_KEY_LABELS[providerId] || "Add API key",
    // Models are stored under the storage alias and shown to callers under the display one.
    storageAlias: isCompatible ? providerId : alias,
    displayAlias: isCompatible ? node?.prefix || providerId : alias,
  };
}

const isLlm = (info) => (info.serviceKinds ?? ["llm"]).includes("llm");

/**
 * The catalogue: every provider that can serve chat models, once each, with all the ways to
 * sign in. `methods` drives the filter, so a dual-auth provider shows under both.
 */
export function listCatalogue() {
  const byId = new Map();
  const add = (group, method, signIn) => {
    for (const [id, info] of Object.entries(group)) {
      if (info.hidden || !isLlm(info)) continue;
      const entry = byId.get(id) || { id, info, methods: new Set() };
      entry.methods.add(method);
      // How a free provider signs in when the registry doesn't say.
      if (signIn && !info.noAuth && !info.authModes) entry.methods.add(signIn);
      for (const mode of info.authModes || []) {
        if (mode === "oauth" || mode === "apikey") entry.methods.add(mode);
      }
      byId.set(id, entry);
    }
  };
  add(OAUTH_PROVIDERS, "oauth");
  add(FREE_PROVIDERS, "free", "oauth");
  add(FREE_TIER_PROVIDERS, "free", "apikey");
  add(APIKEY_PROVIDERS, "apikey");
  add(WEB_COOKIE_PROVIDERS, "cookie");
  return [...byId.values()];
}

export function describeMethods({ info, methods }) {
  if (info.noAuth) return "Free, no sign-in";
  const parts = [];
  if (methods.has("free")) parts.push("Free tier");
  if (methods.has("oauth")) parts.push("OAuth");
  if (methods.has("apikey")) parts.push("API key");
  if (methods.has("cookie")) parts.push("Web cookie");
  return parts.join(" · ");
}

/** Media-only providers are set up on their own pages, not on the chat provider page. */
export function providerPath(providerId, node = null) {
  if (node?.type === "custom-embedding") return `/dashboard/media-providers/embedding/${providerId}`;
  const kinds = AI_PROVIDERS[providerId]?.serviceKinds;
  if (Array.isArray(kinds) && kinds.length > 0 && !kinds.includes("llm")) {
    return `/dashboard/media-providers/${kinds[0]}/${providerId}`;
  }
  return `/dashboard/providers/${providerId}`;
}
