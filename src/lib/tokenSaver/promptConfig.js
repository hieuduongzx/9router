// Custom-prompt presets: { active, presets: [{ name, system, pairs: [{ user, assistant }] }] }.
// Shared by the global settings route and the per-account token-saver route.
const MAX_PROMPT_CONFIG_BYTES = 1024 * 1024;

export function validatePromptConfig(config) {
  if (!Array.isArray(config?.presets) || typeof config.active !== "string") return "Invalid prompt presets";
  if (Buffer.byteLength(JSON.stringify(config)) > MAX_PROMPT_CONFIG_BYTES) return "Prompt presets exceed 1 MB";

  const names = new Set();
  const hasText = value => typeof value === "string" && value.trim();
  for (const preset of config.presets) {
    if (!hasText(preset?.name) || preset.name !== preset.name.trim()) return "Enter a preset name";
    const key = preset.name.toLowerCase();
    if (names.has(key)) return "Preset names must be unique";
    names.add(key);
    if (typeof preset.system !== "string" || !Array.isArray(preset.pairs)) return "Invalid prompt preset";
    if (preset.pairs.some(pair => !hasText(pair?.user) || !hasText(pair?.assistant))) {
      return "Complete both messages in each pair";
    }
  }
  if (config.presets.length ? !config.presets.some(p => p.name === config.active) : config.active !== "") {
    return "Invalid active preset";
  }
  return null;
}

/** Drop unknown fields so only the documented shape is ever persisted. */
export function normalizePromptConfig({ active, presets }) {
  return {
    active,
    presets: presets.map(({ name, system, pairs }) => ({
      name, system, pairs: pairs.map(({ user, assistant }) => ({ user, assistant })),
    })),
  };
}
