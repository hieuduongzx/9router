"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { notFound, useParams, useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";

import ConnectionsCard from "@/app/(dashboard)/dashboard/providers/components/ConnectionsCard";
import ModelsCard from "@/app/(dashboard)/dashboard/providers/components/ModelsCard";
import { WEB_LOGIN_PROVIDERS } from "@/app/(dashboard)/dashboard/providers/components/WebLoginButton";
import { AddCustomEmbeddingModal, Card, ConfirmModal, NoAuthProxyCard, PageActions, ProviderInfoCard } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { AI_PROVIDERS, MEDIA_PROVIDER_KINDS, OAUTH_PROVIDERS, isCustomEmbeddingProvider } from "@/shared/constants/providers";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { notify } from "@/store/notificationStore";
import { ListingError, ListingSkeleton } from "../../components/ListingState";
import PlaygroundImageSettings from "../../components/PlaygroundImageSettings";
import { EmbeddingExampleCard } from "./components/EmbeddingExampleCard";
import { KIND_EXAMPLE_CONFIG } from "./components/exampleShared";
import { GenericExampleCard } from "./components/GenericExampleCard";
import { SttExampleCard } from "./components/SttExampleCard";
import { TtsExampleCard } from "./components/TtsExampleCard";

// For these the provider is the model, so there is no list to manage.
const KINDS_WITHOUT_MODELS = new Set(["tts", "webSearch", "webFetch"]);

/** The registry entry that describes limits and pricing for one kind. */
function infoConfig(provider, kind) {
  const chat = provider.searchViaChat;
  const byKind = {
    webSearch:
      provider.searchConfig ||
      (chat ? { mode: "chat-completions", defaultModel: chat.defaultModel, pricingUrl: chat.pricingUrl, freeTier: chat.freeTier } : null),
    webFetch: provider.fetchConfig,
    tts: provider.ttsConfig,
    stt: provider.sttConfig,
    embedding: provider.embeddingConfig,
    systemone: provider.systemoneConfig,
  };
  return byKind[kind] || null;
}

function OtherKinds({ kinds, id }) {
  const basePath = useShellPath()("/dashboard/media-providers");
  const links = MEDIA_PROVIDER_KINDS.filter((item) => kinds.includes(item.id));
  if (links.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <span>Also available for</span>
      {links.map((item) => (
        <Link key={item.id} href={`${basePath}/${item.id}/${id}`} className="rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">
          {item.label}
        </Link>
      ))}
    </p>
  );
}

function ProviderDetail({ kind, id, provider, customNode }) {
  const shellPath = useShellPath();
  const kindConfig = MEDIA_PROVIDER_KINDS.find((item) => item.id === kind);
  const isCustom = Boolean(customNode);
  const usesImageOAuth = kind === "image" && id === "codex";
  const usesOAuth = usesImageOAuth || (kind === "stt" && Boolean(OAUTH_PROVIDERS[id]));
  const info = isCustom ? null : infoConfig(provider, kind);
  const otherKinds = isCustom ? [] : (provider.serviceKinds ?? []).filter((item) => item !== kind && !provider.hiddenKinds?.includes(item));
  const notice = !isCustom && !provider.deprecated ? provider.notice?.text : "";

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {/* The details card has this link too. */}
      {!isCustom && !info && provider.notice?.apiKeyUrl ? (
        <PageActions>
          <Button asChild variant="outline">
            <a href={provider.notice.apiKeyUrl} target="_blank" rel="noopener noreferrer"><ExternalLink /> Get an API key</a>
          </Button>
        </PageActions>
      ) : null}

      {!isCustom && provider.kindNotice?.[kind] ? (
        <Alert variant="warning"><AlertDescription>{provider.kindNotice[kind]}</AlertDescription></Alert>
      ) : null}
      {notice && !info ? <Alert><AlertDescription>{notice}</AlertDescription></Alert> : null}
      <OtherKinds kinds={otherKinds} id={id} />

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          {!isCustom && provider.noAuth ? (
            <NoAuthProxyCard providerId={id} />
          ) : usesOAuth ? (
            <Card>
              <h2 className="text-base font-semibold">Accounts</h2>
              <p className="mt-1 text-sm text-muted-foreground">{usesImageOAuth ? "Image generation uses your Codex sign-in." : "Transcription uses the accounts you signed in with on the provider page."}</p>
              <Button asChild variant="outline" className="mt-4">
                <Link href={shellPath(`/dashboard/providers/${id}`)}>Manage accounts</Link>
              </Button>
            </Card>
          ) : (
            <ConnectionsCard providerId={id} isOAuth={false} loginProviderId={!isCustom && WEB_LOGIN_PROVIDERS.has(id) ? id : null} />
          )}

          {usesImageOAuth ? <PlaygroundImageSettings /> : null}
          {KINDS_WITHOUT_MODELS.has(kind) ? null : (
            <ModelsCard providerId={id} kindFilter={kind} providerAliasOverride={isCustom ? customNode.prefix : undefined} />
          )}
          {info ? <ProviderInfoCard config={info} provider={provider} title="Details" /> : null}
        </div>

        <div className="min-w-0">
          {kind === "embedding" ? <EmbeddingExampleCard key={id} providerId={id} customAlias={customNode?.prefix} /> : null}
          {kind === "tts" ? <TtsExampleCard key={id} providerId={id} /> : null}
          {kind === "stt" ? <SttExampleCard key={id} providerId={id} /> : null}
          {kindConfig && KIND_EXAMPLE_CONFIG[kind] ? <GenericExampleCard key={`${kind}-${id}`} providerId={id} kind={kind} /> : null}
        </div>
      </div>
    </div>
  );
}

/** A custom embedding endpoint: its name and address live in a provider node, not the registry. */
function CustomEmbeddingDetail({ id }) {
  const router = useRouter();
  const listing = `${useShellPath()("/dashboard/media-providers")}/embedding`;
  const [node, setNode] = useState(undefined);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/provider-nodes", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "The provider could not be loaded");
        if (alive) setNode((body.nodes || []).find((item) => item.id === id) || null);
      })
      .catch((reason) => alive && setError(reason.message));
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  const remove = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/provider-nodes/${id}`, { method: "DELETE" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The provider could not be deleted");
      notify.success(`Deleted ${node.name}`);
      router.push(listing);
    } catch (reason) {
      notify.error(reason.message);
      setDeleting(false);
      setDialog("");
    }
  };

  if (error) {
    return (
      <ListingError
        message={error}
        onRetry={() => {
          setError("");
          setAttempt((current) => current + 1);
        }}
      />
    );
  }
  if (node === undefined) return <ListingSkeleton />;
  if (node === null) return notFound();

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageActions>
        <Button variant="outline" onClick={() => setDialog("delete")}>Delete</Button>
        <Button variant="outline" onClick={() => setDialog("edit")}>Edit</Button>
      </PageActions>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
        <div><dt className="text-muted-foreground">Name</dt><dd className="font-semibold">{node.name || "Custom embedding"}</dd></div>
        <div><dt className="text-muted-foreground">Prefix</dt><dd className="break-all font-mono">{node.prefix}</dd></div>
        <div><dt className="text-muted-foreground">Address</dt><dd className="break-all font-mono">{node.baseUrl}</dd></div>
      </dl>
      <ProviderDetail kind="embedding" id={id} provider={{ id, name: node.name }} customNode={node} />
      <AddCustomEmbeddingModal
        isOpen={dialog === "edit"}
        node={node}
        onClose={() => setDialog("")}
        onSaved={(updated) => {
          setNode(updated);
          setDialog("");
        }}
      />
      <ConfirmModal
        isOpen={dialog === "delete"}
        onClose={() => setDialog("")}
        onConfirm={remove}
        loading={deleting}
        title="Delete provider"
        message={`Requests that use ${node.name} will fail once it is deleted. This can't be undone.`}
        confirmText="Delete provider"
      />
    </div>
  );
}

export default function MediaProviderDetailPage() {
  const { kind, id } = useParams();
  if (!MEDIA_PROVIDER_KINDS.some((item) => item.id === kind)) return notFound();
  if (kind === "embedding" && isCustomEmbeddingProvider(id)) return <CustomEmbeddingDetail key={id} id={id} />;

  const provider = AI_PROVIDERS[id];
  if (!provider || !(provider.serviceKinds ?? ["llm"]).includes(kind)) return notFound();
  return <ProviderDetail key={`${kind}-${id}`} kind={kind} id={id} provider={provider} />;
}
