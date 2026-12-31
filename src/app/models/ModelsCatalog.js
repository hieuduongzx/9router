"use client";

import { useSearchParams } from "next/navigation";

import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import ModelExplorer from "@/app/landing/components/ModelExplorer";

/** `?q=` starts the search filled in, so another page can link to one model. */
export default function ModelsCatalog() {
  const query = useSearchParams().get("q") || "";
  return <ModelExplorer key={query} initialQuery={query} {...usePublishedModels()} />;
}
