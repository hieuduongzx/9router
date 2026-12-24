"use client";

import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import ModelExplorer from "@/app/landing/components/ModelExplorer";

export default function ModelsCatalog() {
  return <ModelExplorer {...usePublishedModels()} />;
}
