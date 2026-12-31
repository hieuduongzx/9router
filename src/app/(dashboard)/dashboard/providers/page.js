"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, LoaderCircle, Plus } from "lucide-react";
import { ConfirmModal, PageActions } from "@/shared/components";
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
import { useTraffic } from "./useProviderTraffic";
import { sortProviderCards } from "./utils";

/** A longer list in the remove dialog would push its warning out of view. */
const NAMES_SHOWN = 8;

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
  const [deleting, setDeleting] = useState(null); // the cards about to be removed
  const [busy, setBusy] = useState(false);
  const traffic = useTraffic();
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

  /** Returns the notice about routes, or null after a failure that was already reported. */
  const setProviderActive = async (card, isActive) => {
    const own = connections.filter((connection) => connection.provider === card.id);
    setConnections((previous) => previous.map((entry) => (entry.provider === card.id ? { ...entry, isActive } : entry)));
    const results = await Promise.allSettled(own.map(({ id }) => requestJson(`/api/providers/${id}`, { method: "PUT", body: { isActive } })));
    if (results.some((result) => result.status === "rejected")) {
      notify.error(`Some connections of ${card.info.name} could not be updated`);
      await load();
      return null;
    }
    // Model routes follow the switch; the server leaves routes alone while another connection is on.
    try {
      const { updated } = await syncRouterMembers(card.id, isActive);
      return routerSyncNotice(isActive, updated);
    } catch (error) {
      notify.error(error.message || "The provider was updated, but its model routes were not");
      return null;
    }
  };

  const toggleProvider = async (card, isActive) => {
    const notice = await setProviderActive(card, isActive);
    if (notice) notify.success(notice);
  };

  const toggleMany = async (targets, isActive) => {
    setBusy(true);
    let done = 0;
    // One at a time: every switch also rewrites the model routes.
    for (const card of targets) {
      if (await setProviderActive(card, isActive) !== null) done += 1;
    }
    if (done > 0) notify.success(`${isActive ? "Turned on" : "Turned off"} ${done === 1 ? "1 provider" : `${done} providers`}`);
    setBusy(false);
  };

  const confirmDelete = async () => {
    setBusy(true);
    let failed = 0;
    for (const card of deleting) {
      const urls = card.node
        ? [`/api/provider-nodes/${card.id}`] // takes its connections along
        : connections.filter((connection) => connection.provider === card.id).map(({ id }) => `/api/providers/${id}`);
      const results = await Promise.allSettled(urls.map((url) => requestJson(url, { method: "DELETE" })));
      if (results.some((result) => result.status === "rejected")) failed += 1;
    }
    const removed = deleting.length - failed;
    if (removed > 0) notify.success(removed === 1 ? "Provider removed" : `${removed} providers removed`);
    if (failed > 0) notify.error(failed === 1 ? "1 provider could not be removed" : `${failed} providers could not be removed`);
    await load();
    setDeleting(null);
    setBusy(false);
  };

  /** `providerIds` narrows a "provider" test; the results come back as one list. */
  const runTest = async (mode, providerIds = [null]) => {
    if (testing) return;
    setTesting(providerIds.length === 1 && providerIds[0] ? providerIds[0] : mode);
    try {
      const results = [];
      for (const providerId of providerIds) {
        const batch = await requestJson("/api/providers/test-batch", { method: "POST", body: { mode, providerId } }, "Could not run the test");
        results.push(...(batch.results || []));
      }
      setTestResults({ results, summary: { total: results.length, passed: results.filter((result) => result.valid).length } });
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
          <div className="divide-y rounded-lg border">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 px-5 py-3.5"><Skeleton className="size-7" /><Skeleton className="h-4 w-40" /></div>
            ))}
          </div>
        </div>
      ) : loadError && cards.length === 0 ? null : (
        <ConnectedProviders
          cards={cards}
          traffic={traffic}
          testingId={testing}
          testsBusy={Boolean(testing)}
          busy={busy}
          onToggle={toggleProvider}
          onToggleMany={toggleMany}
          onTest={(ids) => runTest("provider", ids)}
          onDelete={setDeleting}
          onAdd={goToCatalogue}
        />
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
      {deleting ? (
        <ConfirmModal
          isOpen
          onClose={() => !busy && setDeleting(null)}
          onConfirm={confirmDelete}
          loading={busy}
          title={deleting.length === 1 ? `Remove ${deleting[0].info.name}?` : `Remove ${deleting.length} providers?`}
          message={
            <>
              {deleting.length > 1 ? (
                <span className="mb-3 block break-words">
                  <span data-i18n-skip="true" className="font-semibold text-foreground">{deleting.slice(0, NAMES_SHOWN).map((card) => card.info.name).join(", ")}</span>
                  {deleting.length > NAMES_SHOWN ? <> <span>{`and ${deleting.length - NAMES_SHOWN} more`}</span></> : null}
                </span>
              ) : null}
              <span>Their connections and stored keys are deleted, and model routes stop using them. Past usage stays in Activity. You can&apos;t undo this.</span>
            </>
          }
          confirmText="Remove"
        />
      ) : null}
      <TestResultsModal results={testResults} providerName={providerName} onClose={() => setTestResults(null)} />
    </div>
  );
}
