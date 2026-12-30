// Bound the diagram, never the totals. All smaller nodes retain their links
// through one final "Other" row on each side.
const MAX_NODES = 5;
const OTHER = Symbol("other");

function addNode(nodes, id, label, value, filter) {
  if (!nodes.has(id)) nodes.set(id, { id, label, value: 0, filter });
  nodes.get(id).value += value;
}

function grouped(nodes) {
  const sorted = [...nodes.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  if (sorted.length <= MAX_NODES) return sorted;
  const rest = sorted.splice(MAX_NODES - 1);
  return [...sorted, { id: OTHER, label: "Other", value: rest.reduce((n, node) => n + node.value, 0) }];
}

/** The account view only consumes byApiKey, which carries public model names. */
export function buildTrafficFlow(stats, system, metric) {
  const sources = new Map();
  const models = new Map();
  const entries = [];
  let total = 0;
  const rows = system ? stats.byModel : stats.byApiKey;
  for (const row of Object.values(rows || {})) {
    const value = metric === "tokens" ? Number(row.promptTokens || 0) + Number(row.completionTokens || 0) : Number(row[metric]);
    if (!Number.isFinite(value) || value <= 0) continue;
    const name = row.rawModel || "Unknown model";
    const source = system ? row.providerId || row.provider || "Unknown provider" : row.keyId || row.apiKeyMasked || row.keyName || "Unnamed key";
    const label = system ? row.provider || source : row.keyName || "Unnamed key";
    const filter = system ? row.providerId && { provider: row.providerId } : row.keyId && { keyId: row.keyId };
    addNode(sources, source, label, value, filter);
    addNode(models, name, name, value, row.rawModel ? { model: row.rawModel } : null);
    total += value;
    entries.push({ source, name, value });
  }
  const left = grouped(sources);
  const right = grouped(models);
  const indices = (nodes) => new Map(nodes.map(({ id }, i) => [id, i]));
  const sourceIndex = indices(left);
  const modelIndex = indices(right);
  const matrix = left.map(() => right.map(() => 0));
  for (const { source, name, value } of entries) {
    matrix[sourceIndex.get(source) ?? left.length - 1][modelIndex.get(name) ?? right.length - 1] += value;
  }
  return { left, right, matrix, total };
}

// One scale on both sides, so a request takes up the same width at each end.
export function flowLayout({ left, right, matrix }, rowHeight) {
  const height = Math.max(left.length, right.length) * rowHeight;
  const peak = Math.max(0, ...left.map((node) => node.value), ...right.map((node) => node.value));
  const scale = peak ? (rowHeight - 16) / peak : 0;
  const offsets = (nodes) => nodes.map((node, i) => height * (i + 0.5) / nodes.length - node.value * scale / 2);
  const fromY = offsets(left);
  const toY = offsets(right);
  const links = [];
  matrix.forEach((row, source) => row.forEach((value, target) => {
    if (!value) return;
    const width = value * scale;
    const start = fromY[source] + width / 2;
    const end = toY[target] + width / 2;
    links.push({ source, target, start, end, width });
    fromY[source] += width;
    toY[target] += width;
  }));
  return { links, height };
}
