import { Suspense } from "react";
import { Skeleton } from "@/shared/components/ui/skeleton";
import ProviderLimits from "../usage/components/ProviderLimits";

export default function QuotaPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
      <ProviderLimits />
    </Suspense>
  );
}
