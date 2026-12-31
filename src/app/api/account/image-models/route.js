import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { getModelPricingCatalog } from "@/lib/db/index.js";
import { getImageModels } from "@/lib/playgroundImages";
import { IMAGE_PROVIDER } from "@/shared/constants/imageModels";

export const dynamic = "force-dynamic";

// Only the management view needs to distinguish an unconfigured connection
// from a disabled model. Never send account names, credentials or upstream ids.
export async function GET(request) {
  const account = await getDashboardAccount(request);
  const manage = new URL(request.url).searchParams.get("manage") === "1";
  if (!account || (manage && account.role !== "admin")) {
    return Response.json({ error: "Access denied" }, { status: 403 });
  }
  const models = (await getImageModels()).filter((model) => manage || model.available);
  const targets = models.map(({ id }) => ({ provider: IMAGE_PROVIDER, model: id }));
  const rates = await getModelPricingCatalog(targets);
  return Response.json({
    models: models.map((model, index) => {
      const { pricing, listPricing, discount, defaultPricing, defaultSource, source } = rates[index];
      if (manage) {
        return { ...model, pricing, listPricing, discount, pricingSource: source, defaultPricing, defaultSource, pricingTarget: targets[index] };
      }
      return {
        id: model.id, name: model.name,
        pricing: pricing ? { input: pricing.input, output: pricing.output } : null,
        listPricing: listPricing ? { input: listPricing.input, output: listPricing.output } : null,
        discount,
      };
    }),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
