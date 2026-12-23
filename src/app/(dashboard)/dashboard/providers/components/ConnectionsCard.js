"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Button } from "@/shared/components";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { AI_PROVIDERS } from "@/shared/constants/providers";
import AddApiKeyModal from "../[id]/AddApiKeyModal";
import ConnectionsSection from "../[id]/ConnectionsSection";
import RoutingSettings from "../[id]/RoutingSettings";
import useProviderConnections from "../[id]/useProviderConnections";
import WebLoginButton from "./WebLoginButton";

/** The connections of a media provider, self-contained, with the routing settings below them. */
export default function ConnectionsCard({ providerId, isOAuth, loginProviderId = null }) {
  const provider = useProviderConnections(providerId);
  const [adding, setAdding] = useState(false);
  const info = AI_PROVIDERS[providerId];
  const { connections, proxyPools, loading, reload } = provider;

  if (loading) {
    return (
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-busy="true">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    );
  }

  return (
    <>
      <ConnectionsSection
        provider={provider}
        isOAuth={isOAuth}
        emptyText="Add one to start using this provider."
        addActions={(
          <>
            {loginProviderId ? <WebLoginButton providerId={loginProviderId} onConnected={reload} /> : null}
            <Button size="sm" icon="add" onClick={() => setAdding(true)}>Add connection</Button>
          </>
        )}
      >
        {connections.length > 0 ? <RoutingSettings provider={provider} /> : null}
      </ConnectionsSection>
      {adding ? (
        <AddApiKeyModal
          provider={providerId}
          providerName={info?.name || provider.node?.name || "connection"}
          authType={info?.authType}
          authHint={info?.authHint}
          website={info?.website}
          proxyPools={proxyPools}
          existingNames={connections.map((connection) => connection.name).filter(Boolean)}
          connectionCount={connections.length}
          onSave={async (data) => { await provider.create(data); setAdding(false); }}
          onBulkDone={reload}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  );
}

ConnectionsCard.propTypes = {
  providerId: PropTypes.string.isRequired,
  isOAuth: PropTypes.bool,
  loginProviderId: PropTypes.string,
};
