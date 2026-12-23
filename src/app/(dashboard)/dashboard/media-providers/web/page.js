"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { getProvidersByKind } from "@/shared/constants/providers";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { ListingError, ListingSkeleton } from "../components/ListingState";
import MediaCombos from "../components/MediaCombos";
import ProviderList from "../components/ProviderList";
import { useMediaProviders } from "../components/useMediaProviders";

const KINDS = [
  { id: "webSearch", label: "Search", comboName: "search-combo" },
  { id: "webFetch", label: "Fetch", comboName: "fetch-combo" },
];

function WebProviders() {
  const router = useRouter();
  const pathname = usePathname();
  const requested = useSearchParams().get("kind");
  const active = KINDS.some((kind) => kind.id === requested) ? requested : KINDS[0].id;
  const basePath = useShellPath()("/dashboard/media-providers");
  const media = useMediaProviders({ withCombos: true });

  if (media.loading) return <ListingSkeleton />;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {media.error ? <ListingError message={media.error} onRetry={media.refresh} /> : null}
      <Tabs value={active} onValueChange={(kind) => router.replace(`${pathname}?kind=${kind}`, { scroll: false })} className="gap-8">
        <TabsList>
          {KINDS.map((kind) => (
            <TabsTrigger key={kind.id} value={kind.id}>{kind.label}</TabsTrigger>
          ))}
        </TabsList>
        {KINDS.map((kind) => (
          <TabsContent key={kind.id} value={kind.id} className="flex min-w-0 flex-col gap-10">
            <MediaCombos kind={kind.id} combos={media.combos} connections={media.connections} baseName={kind.comboName} basePath={basePath} />
            <ProviderList
              providers={getProvidersByKind(kind.id)}
              connections={media.connections}
              hrefFor={(provider) => `${basePath}/${kind.id}/${provider.id}`}
              onToggle={media.toggleProvider}
              togglingId={media.togglingId}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

export default function WebProvidersPage() {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <WebProviders />
    </Suspense>
  );
}
