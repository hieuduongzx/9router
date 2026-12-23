import { requestJson } from "../request";

const sameName = (a, b) => a?.toLowerCase() === b?.toLowerCase();

async function ensureModelProvider(name, iconKey) {
  const find = async () => {
    const data = await requestJson("/api/models/providers", {}, "Could not load model providers");
    return (data.providers || []).find((provider) => sameName(provider.name, name));
  };
  const existing = await find();
  if (existing) return existing;
  const response = await fetch("/api/models/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, iconKey }),
  });
  const data = await response.json().catch(() => ({}));
  // 409: someone else created it since the lookup.
  const provider = response.status === 409 ? await find() : data;
  if (!provider?.name) throw new Error(data.error || "Could not create the model provider");
  return provider;
}

/**
 * Publish one upstream model as a model route, or add it to the route that already has its name.
 * Returns "created", "added" or "exists".
 */
export async function exportToRoute({ providerId, providerName, routeModel, modelId }) {
  const name = modelId.split("/").pop() || modelId;
  const modelProvider = await ensureModelProvider(providerName, providerId);
  const { combos = [] } = await requestJson("/api/combos", {}, "Could not load model routes");
  const route = combos.find((combo) => sameName(combo.name, name));

  if (!route) {
    await requestJson(
      "/api/combos",
      { method: "POST", body: { name, models: [routeModel], kind: "llm", modelProvider: modelProvider.name } },
      "Could not create the model route",
    );
    return { result: "created", name };
  }
  if (route.models?.includes(routeModel)) return { result: "exists", name };
  if (route.modelProvider && !sameName(route.modelProvider, modelProvider.name)) {
    throw new Error(`The route ${name} belongs to ${route.modelProvider}, not ${modelProvider.name}.`);
  }
  await requestJson(
    `/api/combos/${route.id}`,
    { method: "PUT", body: { models: [...(route.models || []), routeModel], modelProvider: modelProvider.name } },
    "Could not add the model to the route",
  );
  return { result: "added", name };
}
