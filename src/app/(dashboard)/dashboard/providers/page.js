"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, LoaderCircle, Plus } from "lucide-react";
import { PageActions } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { AI_PROVIDERS } from "@/shared/constants/providers";
import { routerSyncNotice, syncRouterMembers } from "@/shared/utils/syncRouterMembers";
import { useNotificationStore } from "@/store/notificationStore";
import CompatibleEndpointModal from "./components/CompatibleEndpointModal";
import ConnectedProviders from "./components/ConnectedProviders";
import ProviderCatalogue from "./components/ProviderCatalogue";
import ProviderSheet from "./components/ProviderSheet";
import TestResultsModal from "./components/TestResultsModal";
import { getProviderStats, hasLocks } from "./connectionHealth";
import { nodeInfo } from "./providerInfo";
import { requestJson } from "./request";
import useNow from "./useNow";
import { sortProviderCards } from "./utils";

const TEST_GROUPS = [
  { mode: "all", label: "Every connection" },
  { mode: "oauth", label: "OAuth" },
  { mode: "apikey", label: "API key" },
  { mode: "free", label: "Free" },
  { mode: "compatible", label: "Custom" },
];

/** One entry per provider with a connection, plus custom endpoints that don't have one yet. */
function buildCards(connections, nodes, now) {
  const byProvider = new Map();
  for (const node of nodes) {
    if (node.type !== "custom-embedding") byProvider.set(node.id, []);
  }
  for (const connection of connections) {
    byProvider.set(connection.provider, [...(byProvider.get(connection.provider) || []), connection]);
  }
  return sortProviderCards([...byProvider].map(([id, own]) => {
    const node = nodes.find((entry) => entry.id === id) || null;
    return {
      id,
      node,
      info: node ? nodeInfo(node) : AI_PROVIDERS[id] || { id, name: id },
      stats: getProviderStats(own, now),
    };
  }));
}

export default function ProvidersPage() {
  const notify = useNotificationStore();
  const [connections, setConnections] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [testing, setTesting] = useState(null); // a TEST_GROUPS mode, or a provider id
  const [testResults, setTestResults] = useState(null);
  const [opened, setOpened] = useState(null);
  const [customDialect, setCustomDialect] = useState(null);
  const searchRef = useRef(null);
  const now = useNow(connections.some(hasLocks), 5000);

  const load = useCallback(async () => {
    try {
      const [connectionData, nodeData] = await Promise.all([
        requestJson("/api/providers", {}, "Could not load your providers"),
        requestJson("/api/provider-nodes", {}, "Could not load your custom providers"),
      ]);
      setConnections(connectionData.connections || []);
      setNodes(nodeData.nodes || []);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const goToCatalogue = useCallback(() => {
    searchRef.current?.scrollIntoView({ block: "center" });
    searchRef.current?.focus({ preventScroll: true });
  }, []);

  // /providers/new and other pages link here with ?add=1.
  useEffect(() => {
    if (!loading && new URLSearchParams(window.location.search).has("add")) goToCatalogue();
  }, [loading, goToCatalogue]);

  const cards = buildCards(connections, nodes, now);
  const providerName = (id) => cards.find((card) => card.id === id)?.info.name || AI_PROVIDERS[id]?.name || id;

  const toggleProvider = async (card, isActive) => {
    const own = connections.filter((connection) => connection.provider === card.id);
    setConnections((previous) => previous.map((entry) => (entry.provider === card.id ? { ...entry, isActive } : entry)));
    const results = await Promise.allSettled(own.map(({ id }) => requestJson(`/api/providers/${id}`, { method: "PUT", body: { isActive } })));
    if (results.some((result) => result.status === "rejected")) {
      notify.error(`Some connections of ${card.info.name} could not be updated`);
      await load();
      return;
    }
    // Model routes follow the switch; the server leaves routes alone while another connection is on.
    try {
      const { updated } = await syncRouterMembers(card.id, isActive);
      const notice = routerSyncNotice(isActive, updated);
      if (notice) notify.success(notice);
    } catch (error) {
      notify.error(error.message || "The provider was updated, but its model routes were not");
    }
  };

  const runTest = async (mode, providerId = null) => {
    if (testing) return;
    setTesting(providerId || mode);
    try {
      setTestResults(await requestJson("/api/providers/test-batch", { method: "POST", body: { mode, providerId } }, "Could not run the test"));
      await load();
    } catch (error) {
      notify.error(error.message);
    } finally {
      setTesting(null);
    }
  };

  const closeSheet = () => {
    setOpened(null);
    load();
  };

  return (
    <div className="flex min-w-0 flex-col gap-10">
      <PageActions>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" disabled={Boolean(testing) || connections.length === 0}>
              {testing ? <LoaderCircle className="animate-spin" /> : null}
              {testing ? "Testing…" : "Test connections"}
              {testing ? null : <ChevronDown />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {TEST_GROUPS.map(({ mode, label }) => <DropdownMenuItem key={mode} onSelect={() => runTest(mode)}>{label}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button type="button" onClick={goToCatalogue} disabled={loading}><Plus />Add provider</Button>
      </PageActions>

      {loadError ? (
        <Alert variant="destructive">
          <AlertDescription>
            <p>{loadError}</p>
            <Button type="button" size="sm" variant="outline" onClick={load}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading providers">
          <Skeleton className="h-7 w-32" />
          <div className="divide-y rounded-xl border">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 px-5 py-3.5"><Skeleton className="size-7" /><Skeleton className="h-4 w-40" /></div>
            ))}
          </div>
        </div>
      ) : loadError && cards.length === 0 ? null : (
        <ConnectedProviders cards={cards} testingId={testing} testsBusy={Boolean(testing)} onToggle={toggleProvider} onTest={runTest} onAdd={goToCatalogue} />
      )}

      {loading ? null : (
        <ProviderCatalogue
          connectedIds={new Set(cards.map((card) => card.id))}
          searchRef={searchRef}
          onOpen={setOpened}
          onAddCustom={setCustomDialect}
        />
      )}

      {opened ? <ProviderSheet providerId={opened.id} info={opened.info} onClose={closeSheet} /> : null}
      {customDialect ? (
        <CompatibleEndpointModal
          dialect={customDialect}
          onSubmit={async (data) => {
            await requestJson("/api/provider-nodes", { method: "POST", body: data }, "Could not add the provider");
            notify.success(`Added ${data.name}`);
            setCustomDialect(null);
            await load();
          }}
          onClose={() => setCustomDialect(null)}
        />
      ) : null}
      <TestResultsModal results={testResults} providerName={providerName} onClose={() => setTestResults(null)} />
    </div>
  );
}
