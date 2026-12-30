import codexImages from "open-sse/handlers/imageProviders/codex.js";
import { getDisabledModels, getProviderConnections, getSettings } from "@/lib/db/index.js";
import { IMAGE_MODELS, IMAGE_PROVIDER, IMAGE_PROVIDER_ALIAS, imageModelId } from "@/shared/constants/imageModels.js";

// Signing into Codex for chat alone is not permission to share image quota.
// Honor an existing explicit media_gen selection until the admin saves a choice.
export function describeImageModels(settings, connections, disabled) {
  const selection = Array.isArray(settings.playgroundImageModels)
    ? settings.playgroundImageModels
    : [imageModelId(settings.mediaGenModel)];
  const blocked = new Set([...(disabled[IMAGE_PROVIDER] || []), ...(disabled[IMAGE_PROVIDER_ALIAS] || [])]);
  const eligible = connections.filter((connection) =>
    connection.provider === IMAGE_PROVIDER && connection.isActive !== false
    && (connection.accessToken || connection.refreshToken) && codexImages.canUseCredentials(connection),
  );
  return IMAGE_MODELS.map(({ id, name }) => {
    const enabled = selection.includes(id);
    const connected = eligible.some((connection) => {
      const ids = connection.providerSpecificData?.enabledModels;
      return !Array.isArray(ids) || !ids.length || ids.includes(id);
    });
    const disabled = blocked.has("*") || blocked.has(id);
    return { id, name, enabled, connected, disabled, available: enabled && connected && !disabled };
  });
}

export async function getImageModels(settings) {
  const [config, connections, disabled] = await Promise.all([
    settings || getSettings(),
    getProviderConnections({ provider: IMAGE_PROVIDER, isActive: true }),
    getDisabledModels(),
  ]);
  return describeImageModels(config, connections, disabled);
}

// Both discovery endpoints expose the same public names. Apply the caller's
// key restrictions before returning these entries.
export async function getPublishedImageEntries() {
  return (await getImageModels()).filter(({ available }) => available).map(({ id }) => ({
    id, object: "model", owned_by: "OpenAI", kind: "image", capabilities: ["text2img", "edit", "multiImage"],
    endpoints: ["/v1/images/generations", "/v1/images/edits", "/v1/chat/completions"],
  }));
}
