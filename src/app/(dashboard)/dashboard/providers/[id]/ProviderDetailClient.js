"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PropTypes from "prop-types";
import { EmptyState, NoAuthProxyCard, PageActions } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useShellPath } from "@/shared/hooks/useShellPath";
import ProviderUsage from "../components/ProviderUsage";
import { getProviderTraits } from "../providerInfo";
import AddConnection from "./AddConnection";
import ConnectionsSection from "./ConnectionsSection";
import { useHeaderOverrides } from "./CustomHeaders";
import ModelsSection from "./ModelsSection";
import ProviderSettings from "./ProviderSettings";
import useProviderConnections from "./useProviderConnections";
import useProviderModels from "./useProviderModels";

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading provider">
      <Skeleton className="h-10 w-full" />
      {[2, 5].map((rows) => (
        <div key={rows} className="flex flex-col gap-4 rounded-lg border bg-card p-5">
          <Skeleton className="h-6 w-32" />
          {Array.from({ length: rows }, (_, index) => <Skeleton key={index} className="h-9 w-full" />)}
        </div>
      ))}
    </div>
  );
}

/** Where to get a credential, and anything the provider warns about. */
function ProviderNotice({ info }) {
  // Notices from the registry open with an emoji; the alert already marks them.
  const text = (info.deprecated ? info.deprecationNotice : info.notice?.text)?.replace(/^[^\p{L}\p{N}]+/u, "");
  if (!text) return null;
  return (
    <Alert variant={info.deprecated ? "warning" : "default"} role="note">
      <AlertDescription className="text-foreground"><p>{text}</p></AlertDescription>
    </Alert>
  );
}

ProviderNotice.propTypes = { info: PropTypes.object.isRequired };

function CredentialLink({ info }) {
  const href = info.notice?.apiKeyUrl || info.notice?.signupUrl || info.website;
  if (!href) return null;
  const label = info.notice?.apiKeyUrl ? "Get an API key" : info.notice?.signupUrl ? "Sign up" : "Provider website";
  return (
    <Button asChild variant="outline">
      <a href={href} target="_blank" rel="noopener noreferrer">{label}</a>
    </Button>
  );
}

CredentialLink.propTypes = { info: PropTypes.object.isRequired };

/**
 * Everything about one provider. Renders as the detail page, or inside the catalogue's sheet
 * with `embedded`, where the page header isn't ours to add actions to.
 */
export default function ProviderDetailClient({ providerId, embedded = false, onClose }) {
  const router = useRouter();
  const shellPath = useShellPath();
  const providersHref = shellPath("/dashboard/providers");
  const [reconnecting, setReconnecting] = useState(null);
  const provider = useProviderConnections(providerId);
  const traits = getProviderTraits(providerId, provider.node);
  const headers = useHeaderOverrides(providerId);
  const models = useProviderModels({
    providerId,
    traits,
    connections: provider.connections,
    loading: provider.loading,
    thinkingMode: provider.settings.thinkingMode,
  });
  const { info } = traits;

  if (provider.loading) return <DetailSkeleton />;

  if (!info) {
    return (
      <EmptyState
        icon="search_off"
        title={provider.loadError ? "Could not load this provider" : "This provider doesn't exist"}
        description={provider.loadError || "It may have been deleted, or the address is wrong."}
        action={provider.loadError ? (
          <Button type="button" onClick={provider.reload}>Try again</Button>
        ) : embedded ? (
          <Button type="button" onClick={onClose}>Close</Button>
        ) : (
          <Button asChild><Link href={providersHref}>All providers</Link></Button>
        )}
      />
    );
  }

  const hasSettings = !traits.isNoAuth || headers || models.thinkingLevels.length > 0;
  const overview = (
    <div className="flex flex-col gap-6">
      {embedded ? null : <ProviderUsage providerId={providerId} />}
      {traits.isNoAuth ? (
        <NoAuthProxyCard providerId={providerId} />
      ) : (
        <ConnectionsSection
          provider={provider}
          isOAuth={traits.isOAuth}
          emptyText={`Add one to start sending requests to ${info.name}.`}
          onReconnect={traits.supportsReconnect ? setReconnecting : undefined}
          addActions={(
            <AddConnection provider={provider} traits={traits} reconnecting={reconnecting} onReconnectEnd={() => setReconnecting(null)} />
          )}
        />
      )}
      <ModelsSection provider={provider} traits={traits} models={models} />
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {embedded ? null : <PageActions><CredentialLink info={info} /></PageActions>}
      {!embedded && provider.node ? <h2 data-i18n-skip="true" className="font-display text-xl break-words">{info.name}</h2> : null}
      <ProviderNotice info={info} />
      {embedded ? <div className="empty:hidden"><CredentialLink info={info} /></div> : null}
      {hasSettings ? (
        <Tabs defaultValue="overview" className="gap-6">
          <TabsList>
            <TabsTrigger value="overview">{traits.isNoAuth ? "Access and models" : "Connections and models"}</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">{overview}</TabsContent>
          <TabsContent value="settings">
            <ProviderSettings
              provider={provider}
              traits={traits}
              thinkingLevels={models.thinkingLevels}
              headers={headers}
              onDeleted={() => (embedded ? onClose?.() : router.push(providersHref))}
            />
          </TabsContent>
        </Tabs>
      ) : overview}
    </div>
  );
}

ProviderDetailClient.propTypes = {
  providerId: PropTypes.string.isRequired,
  embedded: PropTypes.bool,
  onClose: PropTypes.func,
};
