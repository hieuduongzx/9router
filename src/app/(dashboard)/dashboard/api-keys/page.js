import { Suspense } from "react";
import ApiKeysPageClient from "./ApiKeysPageClient";

export default function ApiKeysPage() {
  return (
    <Suspense>
      <ApiKeysPageClient />
    </Suspense>
  );
}
