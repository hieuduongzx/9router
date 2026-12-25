import { parseJson } from "./jsonCol.js";

const memberId = (member) => String(typeof member === "string" ? member : member?.model || member?.id || "").trim();

/**
 * Name of the route a client called, for a stored usage row.
 *
 * Rows store the upstream model ("gemini-3-pro-preview"), which means nothing to
 * someone who called "gemini". New rows carry the called name in `meta.publicModel`;
 * for older ones it is worked out from the routes that contain that model.
 *
 * @returns {Promise<(row: { model?: string, meta?: string|object }) => string>}
 */
export async function createRouteNamer() {
  const byMember = new Map();
  try {
    const [{ getCombos }, { getPublishedModels }] = await Promise.all([
      import("../repos/combosRepo.js"),
      import("../repos/publishedModelsRepo.js"),
    ]);
    const [combos, published] = await Promise.all([getCombos(), getPublishedModels()]);
    const publishedIds = new Set(published.map((entry) => entry.comboId));
    for (const combo of combos || []) {
      for (const member of combo.models || []) {
        const full = memberId(member);
        if (!full) continue;
        // Members are "provider/model" and rows store the part after the provider.
        const bare = full.includes("/") ? full.slice(full.indexOf("/") + 1) : full;
        for (const key of new Set([full, bare])) {
          // A model can sit in several routes: a published one wins, then one of the same name.
          const score = (publishedIds.has(combo.id) ? 2 : 0) + (combo.name === bare ? 1 : 0);
          const known = byMember.get(key);
          if (!known || score > known.score) byMember.set(key, { name: combo.name, score });
        }
      }
    }
  } catch {
    // Without routes every row keeps its stored name.
  }

  return (row) => {
    const meta = typeof row?.meta === "string" ? parseJson(row.meta, null) : row?.meta;
    if (typeof meta?.publicModel === "string" && meta.publicModel) return meta.publicModel;
    const model = String(row?.model || "unknown");
    return byMember.get(model)?.name || model;
  };
}
