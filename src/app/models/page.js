import { Suspense } from "react";

import PublicPage from "@/app/landing/components/PublicPage";
import ModelsCatalog from "./ModelsCatalog";

export { publicViewport as viewport } from "@/app/landing/viewport";

export const metadata = {
  title: "Model rates | Router2k",
  description: "Every published model with its provider, context window, capabilities and price per million tokens.",
};

export default function PublicModelsPage() {
  return (
    <PublicPage
      title="Models and prices"
      description="What each model costs per million tokens. This is the same list the gateway charges from."
    >
      <Suspense><ModelsCatalog /></Suspense>
    </PublicPage>
  );
}
