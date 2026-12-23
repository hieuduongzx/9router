/**
 * Routing strategies of combos and model routes. They live in one settings
 * object keyed by name, so it is read again right before writing: a change made
 * in another tab must not be overwritten.
 */
export async function updateComboStrategies(change) {
  const read = await fetch("/api/settings", { cache: "no-store" });
  const settings = await read.json().catch(() => ({}));
  if (!read.ok) throw new Error(settings.error || "Settings could not be loaded");

  const defaultStrategy = settings.comboStrategy || "fallback";
  const strategies = { ...(settings.comboStrategies || {}) };
  change(strategies);
  if (defaultStrategy === "fallback") {
    // Plain fallback needs no entry, unless the default for every route is something else.
    for (const [name, value] of Object.entries(strategies)) {
      if (!value?.fallbackStrategy || value.fallbackStrategy === "fallback") delete strategies[name];
    }
  }

  const write = await fetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ comboStrategies: strategies }),
  });
  if (!write.ok) {
    const body = await write.json().catch(() => ({}));
    throw new Error(body.error || "The routing strategy could not be saved");
  }
  return { strategies, defaultStrategy };
}
