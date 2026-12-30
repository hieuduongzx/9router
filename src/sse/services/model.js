// Re-export from open-sse with localDb integration
import { getModelAliases, getComboByName, getProviderNodes, getProviderConnections } from "@/lib/localDb";
import { comboRoutedModels } from "open-sse/services/comboMembers.js";
import { parseModel as parseModelCore, resolveModelAliasFromMap, getModelInfoCore } from "open-sse/services/model.js";
import REGISTRY from "open-sse/providers/registry/index.js";
import { IMAGE_PROVIDER, imageModelId } from "@/shared/constants/imageModels.js";

// Local provider alias overrides (HMR-friendly, applied on top of open-sse map)
const LOCAL_PROVIDER_ALIASES = {
  xmtp: "xiaomi-tokenplan",
  "xiaomi-tokenplan": "xiaomi-tokenplan",
};

const RESERVED_PROVIDER_PREFIXES = new Set(Object.keys(LOCAL_PROVIDER_ALIASES));
for (const entry of REGISTRY) {
  RESERVED_PROVIDER_PREFIXES.add(entry.id);
  if (entry.alias) RESERVED_PROVIDER_PREFIXES.add(entry.alias);
  for (const alias of entry.aliases || []) RESERVED_PROVIDER_PREFIXES.add(alias);
}

export function parseModel(modelStr) {
  const parsed = parseModelCore(modelStr);
  if (parsed?.providerAlias && LOCAL_PROVIDER_ALIASES[parsed.providerAlias]) {
    return { ...parsed, provider: LOCAL_PROVIDER_ALIASES[parsed.providerAlias] };
  }
  return parsed;
}

/**
 * Resolve model alias from localDb
 */
export async function resolveModelAlias(alias) {
  const aliases = await getModelAliases();
  return resolveModelAliasFromMap(alias, aliases);
}

/**
 * Get full model info (parse or resolve)
 */
export async function getModelInfo(modelStr) {
  // Bare GPT Image 2.6 names must use the same identity as their cx/ spelling,
  // including when the key allowlist is resolved.
  const image = imageModelId(modelStr);
  if (image) return { provider: IMAGE_PROVIDER, model: image };
  const parsed = parseModel(modelStr);

  if (!parsed.isAlias) {
    // Provider-node prefixes are user-defined. They must not override built-in
    // provider ids/aliases such as `cf`, `cloudflare-ai`, `openai`, or `hf`.
    if (!RESERVED_PROVIDER_PREFIXES.has(parsed.providerAlias)) {
      const openaiNodes = await getProviderNodes({ type: "openai-compatible" });
      const matchedOpenAI = openaiNodes.find((node) => node.prefix === parsed.providerAlias);
      if (matchedOpenAI) {
        return { provider: matchedOpenAI.id, model: parsed.model };
      }

      const anthropicNodes = await getProviderNodes({ type: "anthropic-compatible" });
      const matchedAnthropic = anthropicNodes.find((node) => node.prefix === parsed.providerAlias);
      if (matchedAnthropic) {
        return { provider: matchedAnthropic.id, model: parsed.model };
      }

      const embeddingNodes = await getProviderNodes({ type: "custom-embedding" });
      const matchedEmbedding = embeddingNodes.find((node) => node.prefix === parsed.providerAlias);
      if (matchedEmbedding) {
        return { provider: matchedEmbedding.id, model: parsed.model };
      }
    }
    return {
      provider: parsed.provider,
      model: parsed.model
    };
  }

  // Check if this is a combo name before resolving as alias
  // This prevents combo names from being incorrectly routed to providers
  const combo = await getComboByName(parsed.model);
  if (combo) {
    // Return null provider to signal this should be handled as combo
    // The caller (handleChat) will detect this and handle it as combo
    return { provider: null, model: parsed.model };
  }

  return fallbackToClaudeOAuth(await getModelInfoCore(modelStr, getModelAliases));
}

/**
 * Check if model is a combo and get models list
 * @returns {Promise<string[]|null>} Array of models or null if not a combo
 */
export async function getComboModels(modelStr) {
  const combo = await getComboRoute(modelStr);
  return combo?.models?.length ? combo.models : null;
}

/**
 * Resolve a public model route and its model-level defaults.
 *
 * `models` is the ROUTED set: members switched off in the dashboard are already
 * removed, so no caller has to remember to filter. A route whose every member
 * is off resolves to null — same as an empty route.
 * @returns {Promise<object|null>}
 */
export async function getComboRoute(modelStr) {
  // Only check if it's not in provider/model format
  if (modelStr.includes("/") || imageModelId(modelStr)) return null;

  const combo = await getComboByName(modelStr);
  if (!combo) return null;
  const models = comboRoutedModels(combo);
  if (models.length === 0) return null;
  // Reuse the row when nothing is disabled — the common path copies nothing.
  return models === combo.models ? combo : { ...combo, models };
}

// A bare `claude-*` id infers provider "anthropic" (API key). When no anthropic
// connection is active but a Claude OAuth connection is, use "claude" instead of
// failing with "No active credentials for provider: anthropic" (same idea as the
// Codex-only gpt-* rules in open-sse/services/model.js).
async function fallbackToClaudeOAuth(info) {
  if (info?.provider !== "anthropic") return info;
  const hasActive = async (provider) =>
    (await getProviderConnections({ provider, isActive: true })).length > 0;
  if (await hasActive("anthropic")) return info;
  if (!(await hasActive("claude"))) return info;
  return { ...info, provider: "claude" };
}
