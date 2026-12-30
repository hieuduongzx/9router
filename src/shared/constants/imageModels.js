// These names always select image generation, including via Chat Completions.
// A text route or provider discovery result cannot override their publication.
export const IMAGE_MODELS = [
  { id: "gpt-image-2.6-flare", name: "GPT Image 2.6 Flare" },
  { id: "gpt-image-2.6-sunburst", name: "GPT Image 2.6 Sunburst" },
];

export const IMAGE_PROVIDER = "codex";
export const IMAGE_PROVIDER_ALIAS = "cx";

export const CHAT_COMPLETIONS_PATH = /^\/(?:api\/)?v1\/(?:v1\/)?chat\/completions\/?$/;

export function imageModelId(value) {
  if (typeof value !== "string") return null;
  const id = value.trim().toLowerCase();
  return IMAGE_MODELS.find((model) =>
    id === model.id || id === `${IMAGE_PROVIDER}/${model.id}` || id === `${IMAGE_PROVIDER_ALIAS}/${model.id}`,
  )?.id || null;
}

export function imageModelsForKey(models, key) {
  if (!key) return [];
  if (!key.access?.restricted) return models;
  const allowed = new Set((key.access.allow || []).map(imageModelId).filter(Boolean));
  return models.filter(({ id }) => allowed.has(id));
}
