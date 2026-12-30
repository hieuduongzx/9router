"use client";

import { useEffect, useState } from "react";
import { notFound, useParams, useRouter } from "next/navigation";
import PropTypes from "prop-types";

import { AddCustomEmbeddingModal, PageActions } from "@/shared/components";
import EmptyState from "@/shared/components/EmptyState";
import { Button } from "@/shared/components/ui/button";
import { MEDIA_PROVIDER_KINDS, getProvidersByKind } from "@/shared/constants/providers";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { ListingError, ListingSkeleton } from "../components/ListingState";
import MediaCombos from "../components/MediaCombos";
import PlaygroundImageSettings from "../components/PlaygroundImageSettings";
import ProviderList from "../components/ProviderList";
import { useMediaProviders } from "../components/useMediaProviders";

// Kinds with combos on this page, and the name a new one starts from. Image and
// speech ("image-combo", "tts-combo") are hidden for now; web search and fetch
// have their own page.
const COMBO_BASE_NAMES = {};

function KindListing({ kind }) {
  const basePath = useShellPath()("/dashboard/media-providers");
  const isEmbedding = kind === "embedding";
  const comboName = COMBO_BASE_NAMES[kind];
  const media = useMediaProviders({ withCustomNodes: isEmbedding, withCombos: Boolean(comboName) });
  const [adding, setAdding] = useState(false);

  const providers = [
    ...getProvidersByKind(kind),
    ...media.customNodes.map((node) => ({ id: node.id, name: node.name || "Custom embedding", isCustom: true })),
  ];

  if (media.loading) return <ListingSkeleton />;

  return (
    <div className="flex min-w-0 flex-col gap-10">
      {isEmbedding ? (
        <PageActions>
          <Button variant="outline" onClick={() => setAdding(true)}>Add custom embedding</Button>
        </PageActions>
      ) : null}

      {media.error ? <ListingError message={media.error} onRetry={media.refresh} /> : null}
      {kind === "image" ? <PlaygroundImageSettings key={media.connections.filter((c) => c.provider === "codex" && c.isActive).length} /> : null}
      {comboName ? (
        <MediaCombos kind={kind} combos={media.combos} connections={media.connections} baseName={comboName} basePath={basePath} />
      ) : null}
      {providers.length > 0 ? (
        <ProviderList
          providers={providers}
          connections={media.connections}
          hrefFor={(provider) => `${basePath}/${kind}/${provider.id}`}
          onToggle={media.toggleProvider}
          togglingId={media.togglingId}
        />
      ) : (
        <EmptyState title="No providers yet" description="No provider supports this kind of media so far." />
      )}

      {isEmbedding ? (
        <AddCustomEmbeddingModal
          isOpen={adding}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            media.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

KindListing.propTypes = { kind: PropTypes.string.isRequired };

export default function MediaProviderKindPage() {
  const { kind } = useParams();
  const router = useRouter();
  const webPath = `${useShellPath()("/dashboard/media-providers")}/web?kind=${kind}`;
  // Search and fetch share one page.
  const isWeb = kind === "webSearch" || kind === "webFetch";

  useEffect(() => {
    if (isWeb) router.replace(webPath);
  }, [isWeb, router, webPath]);

  if (!MEDIA_PROVIDER_KINDS.some((item) => item.id === kind)) return notFound();
  return isWeb ? <ListingSkeleton /> : <KindListing key={kind} kind={kind} />;
}
