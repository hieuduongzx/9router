"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { notFound, useParams, useRouter } from "next/navigation";
import PropTypes from "prop-types";
import { Plus } from "lucide-react";

import { ConfirmModal, Input, ModelSelectModal, PageActions } from "@/shared/components";
import EmptyState from "@/shared/components/EmptyState";
import MemberOrderEditor from "@/shared/components/MemberOrderEditor";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { MEDIA_PROVIDER_KINDS } from "@/shared/constants/providers";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { updateComboStrategies } from "@/shared/utils/comboStrategies";
import { describeMember, memberHealth } from "@/shared/utils/memberHealth";
import { notify } from "@/store/notificationStore";
import { comboRoutedModels, normalizeDisabledMembers } from "open-sse/services/comboMembers.js";
import { ListingError, ListingSkeleton } from "../../components/ListingState";
import {
  DownloadLink,
  RequestSection,
  ResponseSection,
  TryItCard,
  assertOk,
  shellQuote,
  shortenBase64,
  useTryIt,
} from "../../[kind]/[id]/components/exampleShared";

const NAME_REGEX = /^[a-zA-Z0-9_.\-]+$/;

const EXAMPLES = {
  webSearch: { path: "/v1/search", body: { query: "What is the latest news about AI?", search_type: "web", max_results: 5 } },
  webFetch: { path: "/v1/web/fetch", body: { url: "https://example.com", format: "markdown" } },
  image: { path: "/v1/images/generations", body: { prompt: "A cat playing the piano", n: 1, size: "1024x1024" } },
  tts: { path: "/v1/audio/speech", body: { input: "Hello, this is a test.", voice: "alloy" } },
};

const valueOf = (model) => model?.value || model?.name || model;

async function getJson(url, message) {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || message);
    error.status = response.status;
    throw error;
  }
  return body;
}

function TryCombo({ combo, disabled }) {
  const { path, body } = EXAMPLES[combo.kind];
  const tryIt = useTryIt();
  const [result, setResult] = useState(null);
  const request = { model: combo.name, ...body };

  const blobUrl = result?.blobUrl;
  useEffect(() => () => blobUrl && URL.revokeObjectURL(blobUrl), [blobUrl]);

  const send = () => {
    setResult(null);
    return tryIt.run(async (headers) => {
      const response = await fetch(`/api${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(request),
      });
      await assertOk(response);
      const type = response.headers.get("content-type") || "";
      if (type.startsWith("image/") || type.startsWith("audio/") || type === "application/octet-stream") {
        setResult({ blobUrl: URL.createObjectURL(await response.blob()), isImage: type.startsWith("image/") });
        return;
      }
      const json = await response.json();
      const first = combo.kind === "image" ? json?.data?.[0] : null;
      setResult({ json, isImage: true, imageUrl: first?.b64_json ? `data:image/png;base64,${first.b64_json}` : first?.url || "" });
    });
  };

  const mediaUrl = result?.blobUrl || result?.imageUrl;
  return (
    <TryItCard>
      <RequestSection
        tryIt={tryIt}
        onRun={send}
        disabled={disabled}
        buildCommand={(key) => `curl -X POST ${tryIt.address}${path} \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${key}" \\
  -d ${shellQuote(JSON.stringify(request))}`}
      />
      {result ? (
        <ResponseSection
          latency={tryIt.latency}
          text={result.json ? JSON.stringify(shortenBase64(result.json), null, 2) : ""}
          copyText={result.json ? JSON.stringify(result.json, null, 2) : ""}
        >
          {mediaUrl ? (
            <div className="flex min-w-0 flex-col items-start gap-3">
              {result.isImage ? (
                <img src={mediaUrl} alt="Generated result" decoding="async" className="max-w-full rounded-lg border border-border" />
              ) : (
                <audio controls src={mediaUrl} className="w-full" />
              )}
              <DownloadLink href={mediaUrl} filename={result.isImage ? "image.png" : "speech.mp3"} />
            </div>
          ) : null}
        </ResponseSection>
      ) : null}
    </TryItCard>
  );
}

TryCombo.propTypes = { combo: PropTypes.object.isRequired, disabled: PropTypes.bool };

export default function MediaComboPage() {
  const { id } = useParams();
  const router = useRouter();
  const basePath = useShellPath()("/dashboard/media-providers");
  const [combo, setCombo] = useState(undefined);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [strategy, setStrategy] = useState("fallback");
  const [connections, setConnections] = useState([]);
  const [aliases, setAliases] = useState({});
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Every change saves at once. Saves run one after another so a slow one can't undo a later one.
  const queue = useRef(Promise.resolve());

  const load = useCallback(async () => {
    try {
      const [loaded, settings, providers] = await Promise.all([
        getJson(`/api/combos/${id}`, "The combo could not be loaded"),
        getJson("/api/settings", "Settings could not be loaded"),
        getJson("/api/providers", "Providers could not be loaded"),
      ]);
      setCombo(loaded);
      setName(loaded.name);
      setStrategy(settings.comboStrategies?.[loaded.name]?.fallbackStrategy || settings.comboStrategy || "fallback");
      setConnections(providers.connections || []);
      setError("");
      // Neither of these is needed to edit the combo.
      getJson("/api/models/alias").then((body) => setAliases(body.aliases || {})).catch(() => {});
      getJson("/api/usage/logs")
        .then((lines) => setLogs(lines.filter((line) => typeof line === "string" && line.includes(loaded.name)).slice(0, 50)))
        .catch(() => {});
    } catch (reason) {
      if (reason.status === 404) setCombo(null);
      else setError(reason.message);
    }
  }, [id]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  if (error) return <ListingError message={error} onRetry={load} />;
  if (combo === undefined) return <ListingSkeleton />;
  if (combo === null) return notFound();

  const kindLabel = MEDIA_PROVIDER_KINDS.find((item) => item.id === combo.kind)?.label || "Media";
  const isWeb = combo.kind === "webSearch" || combo.kind === "webFetch";
  const listing = isWeb ? `${basePath}/web?kind=${combo.kind}` : `${basePath}/${combo.kind}`;
  const members = combo.models || [];
  const disabledMembers = combo.disabledMembers || [];
  const context = { connections };

  const save = (patch) => {
    const work = queue.current.then(async () => {
      const response = await fetch(`/api/combos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The combo could not be saved");
      return body;
    });
    queue.current = work.catch(() => {});
    return work;
  };

  const updateMembers = async (nextMembers, nextDisabled = disabledMembers) => {
    const patch = { models: nextMembers, disabledMembers: normalizeDisabledMembers(nextDisabled, nextMembers) };
    setCombo((current) => ({ ...current, ...patch }));
    try {
      await save(patch);
    } catch (reason) {
      notify.error(reason.message);
      load();
    }
  };

  const add = (models) => updateMembers([...new Set([...members, ...[models].flat().map(valueOf).filter(Boolean)])]);
  const remove = (models) => {
    const gone = new Set([models].flat().map(valueOf));
    updateMembers(members.filter((member) => !gone.has(member)));
  };

  const rename = async () => {
    const next = name.trim();
    if (next === combo.name) return;
    if (!NAME_REGEX.test(next)) {
      setNameError(next ? "Use letters, numbers, hyphens, underscores and dots only." : "Enter a name.");
      return;
    }
    const previous = combo.name;
    try {
      await save({ name: next });
      setCombo((current) => ({ ...current, name: next }));
      setNameError("");
      // The strategy is stored under the name, so it has to move with it.
      await updateComboStrategies((all) => {
        if (all[previous]) all[next] = all[previous];
        delete all[previous];
      });
      notify.success(`Renamed to ${next}`);
    } catch (reason) {
      setNameError(reason.message);
    }
  };

  const changeStrategy = async (next) => {
    const previous = strategy;
    setStrategy(next);
    try {
      await updateComboStrategies((all) => {
        all[combo.name] = { ...all[combo.name], fallbackStrategy: next };
      });
    } catch (reason) {
      setStrategy(previous);
      notify.error(reason.message);
    }
  };

  const deleteCombo = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/combos/${id}`, { method: "DELETE" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The combo could not be deleted");
      notify.success(`Deleted ${combo.name}`);
      router.push(listing);
    } catch (reason) {
      notify.error(reason.message);
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-10">
      <PageActions>
        <Button variant="outline" onClick={() => setConfirming(true)}>Delete combo</Button>
      </PageActions>

      <div className="grid min-w-0 grid-cols-1 items-start gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="flex min-w-0 flex-col gap-10">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              rename();
            }}
            className="flex items-start gap-2 sm:max-w-md"
          >
            <Input
              label="Name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError("");
              }}
              hint={`Send this as the model in ${kindLabel.toLowerCase()} requests.`}
              error={nameError}
              spellCheck={false}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="outline" disabled={name.trim() === combo.name} className="mt-[1.375rem]">Rename</Button>
          </form>

          <section className="min-w-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Order</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {strategy === "round-robin" ? "Providers take turns going first. If one fails, the rest are tried in order." : "Tried from top to bottom until one answers. Changes save as you make them."}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setPicking(true)}><Plus /> Add providers</Button>
            </div>
            <SegmentedControl
              ariaLabel="Routing"
              value={strategy === "round-robin" ? "round-robin" : "fallback"}
              onChange={changeStrategy}
              options={[
                { value: "fallback", label: "Fallback" },
                { value: "round-robin", label: "Round robin" },
              ]}
              className="mb-4"
            />
            {members.length > 0 ? (
              <MemberOrderEditor
                members={members}
                disabledMembers={disabledMembers}
                onChange={(next) => updateMembers(next)}
                onRemove={(index) => updateMembers(members.filter((_, position) => position !== index))}
                onToggle={(member, enabled) =>
                  updateMembers(members, enabled ? disabledMembers.filter((item) => item !== member) : [...disabledMembers, member])
                }
                describe={(member) => describeMember(member, context)}
                getStatus={(member) => memberHealth(member, context)}
              />
            ) : (
              <div className="rounded-lg border border-border">
                <EmptyState compact title="No providers yet" description="Add the providers this combo should try. The first one goes first." />
              </div>
            )}
          </section>

          <section className="min-w-0">
            <h2 className="mb-3 text-base font-semibold">Recent requests</h2>
            {logs.length > 0 ? (
              <pre className="max-h-96 overflow-auto rounded-lg bg-muted px-4 py-3 font-mono text-xs">{logs.join("\n")}</pre>
            ) : (
              <p className="text-sm text-muted-foreground">No requests have used this combo yet.</p>
            )}
          </section>
        </div>

        {EXAMPLES[combo.kind] ? <TryCombo combo={combo} disabled={comboRoutedModels(combo).length === 0} /> : null}
      </div>

      {picking ? (
        <ModelSelectModal
          isOpen
          onClose={() => setPicking(false)}
          onSelect={add}
          onDeselect={remove}
          onSelectBatch={add}
          onDeselectBatch={remove}
          activeProviders={connections.filter((item) => item.isActive !== false)}
          modelAliases={aliases}
          title="Add providers"
          kindFilter={combo.kind}
          addedModelValues={members}
          closeOnSelect={false}
        />
      ) : null}
      <ConfirmModal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={deleteCombo}
        loading={deleting}
        title="Delete combo"
        message={`Requests that use ${combo.name} will fail once it is deleted. This can't be undone.`}
        confirmText="Delete combo"
      />
    </div>
  );
}
