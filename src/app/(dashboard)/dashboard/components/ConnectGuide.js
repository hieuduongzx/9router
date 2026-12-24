"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Check, Copy, Minus, Plus, Zap } from "lucide-react";

import LegacyButton from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import LegacySelect from "@/shared/components/Select";
import { Button } from "@/shared/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { API_KEY_NAME_MAX_LENGTH } from "@/shared/constants/apiKeys.js";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { isKeyExpired } from "@/shared/utils/keyLimits.js";
import { formatRate } from "@/shared/utils/rates";
import { estimateCost, streamReply } from "../basic-chat/chatRequest";
import { CLIENTS } from "./connectClients";
import { fetchJson, formatUsd, maskKey } from "./format";

const KEY_PLACEHOLDER = "<your-api-key>";
const MODEL_PLACEHOLDER = "<model-id>";
const TEST_MESSAGE = "Reply with one short sentence that confirms you received this.";
const TEST_TIMEOUT_MS = 60_000;

/** A key that would be accepted right now, so a snippet doesn't fail on arrival. */
const isUsable = (key) => key.isActive !== false && !isKeyExpired(key) && !key.limitStatus?.blocked;

function Step({ number, title, hint, last = false, children }) {
  return (
    <li className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-4 pb-7 last:pb-0">
      {last ? null : <span aria-hidden className="absolute bottom-1 left-[9.5px] top-7 w-px bg-input" />}
      <span aria-hidden className="mt-px flex size-5 items-center justify-center rounded-full border border-input bg-control text-[11px] font-medium shadow-lift">{number}</span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    </li>
  );
}
Step.propTypes = { number: PropTypes.number, title: PropTypes.string, hint: PropTypes.node, last: PropTypes.bool, children: PropTypes.node };

function CreateKey({ onCreated }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      await fetchJson("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      await onCreated();
    } catch (reason) {
      setError(reason.message || "The key was not created. Try again.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex max-w-md flex-col gap-2 sm:flex-row sm:items-start">
      <Input
        aria-label="Key name"
        className="min-w-0 flex-1"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="my-laptop"
        maxLength={API_KEY_NAME_MAX_LENGTH}
        error={error}
      />
      <LegacyButton type="submit" loading={saving} disabled={!name.trim()}>Create key</LegacyButton>
    </form>
  );
}
CreateKey.propTypes = { onCreated: PropTypes.func.isRequired };

/** Sends one real message, so "connected" is something the person has seen. */
function TestCall({ apiKey, model, onAnswered }) {
  const [state, setState] = useState({ phase: "idle" });
  const ready = Boolean(apiKey && model);

  const run = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);
    setState({ phase: "running", text: "" });
    try {
      const result = await streamReply({
        apiKey,
        model: model.id,
        messages: [{ role: "user", content: TEST_MESSAGE }],
        signal: controller.signal,
        onText: (text) => setState({ phase: "running", text }),
      });
      setState({ phase: "done", ...result, cost: estimateCost(result.usage, model.pricing) });
      onAnswered();
    } catch (reason) {
      setState({ phase: "failed", message: reason?.name === "AbortError" ? "No answer within a minute" : reason.message });
    } finally {
      clearTimeout(timer);
    }
  };

  return (
    <div className="grid gap-3">
      <LegacyButton variant="outline" className="justify-self-start" onClick={run} disabled={!ready} loading={state.phase === "running"}>
        {state.phase === "running" ? null : <Zap />}
        {state.phase === "done" || state.phase === "failed" ? "Test again" : "Send a test message"}
      </LegacyButton>
      <div role="status" className="empty:hidden">
        {state.text ? (
          <div className="rounded-md border bg-control p-3">
            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm" data-i18n-skip="true">{state.text}</p>
            {state.phase === "done" ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1 text-success"><Check aria-hidden className="size-3.5" />Connected</span>
                <span className="tabular-nums">{(state.totalMs / 1000).toFixed(1)}s</span>
                {state.cost === null ? null : <span className="tabular-nums">{formatUsd(state.cost)}</span>}
              </p>
            ) : null}
          </div>
        ) : null}
        {state.phase === "failed" ? <p className="text-sm text-destructive">{state.message}</p> : null}
      </div>
    </div>
  );
}
TestCall.propTypes = { apiKey: PropTypes.string, model: PropTypes.object, onAnswered: PropTypes.func.isRequired };

/** Key, model, snippet and a live check, in the order they have to happen. */
export default function ConnectGuide({ keys, open, onOpenChange, onChanged }) {
  const { baseUrl } = useGatewayBaseUrl();
  const { models, loading: modelsLoading } = usePublishedModels();
  const { copied, copy } = useCopyToClipboard();
  const [keyId, setKeyId] = useState("");
  const [modelId, setModelId] = useState("");

  const usable = keys.filter(isUsable);
  const selectedKey = usable.find((key) => key.id === keyId) || usable[0] || null;
  // A restricted key can only call what it lists, so only offer those models.
  const access = selectedKey?.access;
  const allowed = access?.restricted ? new Set(access.allow.map((entry) => entry.toLowerCase())) : null;
  const callable = allowed ? models.filter((model) => allowed.has(model.id.toLowerCase())) : models;
  const model = callable.find((entry) => entry.id === modelId) || callable[0] || null;

  const shown = { baseUrl, model: model?.id || MODEL_PLACEHOLDER, key: maskKey(selectedKey?.key) || KEY_PLACEHOLDER };
  const real = { ...shown, key: selectedKey?.key || KEY_PLACEHOLDER };
  const icon = (id) => (copied === id ? <Check aria-hidden /> : <Copy aria-hidden />);

  return (
    <section id="connect" aria-labelledby="connect-title" className="min-w-0 scroll-mt-16 rounded-lg border bg-card">
      <div className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
        <div>
          <h2 id="connect-title" className="text-sm font-semibold">Connect a client</h2>
          <p className="text-sm text-muted-foreground">Any app that speaks the OpenAI or Anthropic API works here.</p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-mr-1.5 text-muted-foreground"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-controls="connect-body"
          aria-label={open ? "Hide the guide" : "Show the guide"}
          title={open ? "Hide the guide" : "Show the guide"}
        >
          {open ? <Minus /> : <Plus />}
        </Button>
      </div>

      {open ? (
        <div id="connect-body" className="px-4 pb-5 sm:px-5">
          <Tabs defaultValue={CLIENTS[0].id} className="min-w-0 gap-6">
            <TabsList aria-label="Client">
              {CLIENTS.map((client) => <TabsTrigger key={client.id} value={client.id}>{client.label}</TabsTrigger>)}
            </TabsList>
            {CLIENTS.map((client) => (
              <TabsContent key={client.id} value={client.id} className="min-w-0">
                <ol>
                  <Step number={1} title="Choose a key" hint={usable.length ? "Use a separate key for each app, so you can limit or stop one alone." : "Name it after the app that will use it."}>
                    {usable.length ? (
                      <div className="flex max-w-md items-center gap-2">
                        <LegacySelect
                          aria-label="Key"
                          className="min-w-0 flex-1"
                          value={selectedKey?.id || ""}
                          onChange={(event) => setKeyId(event.target.value)}
                          options={usable.map((key) => ({ value: key.id, label: key.name || maskKey(key.key) }))}
                        />
                        <Button variant="outline" size="icon" onClick={() => copy(selectedKey.key, "key")} aria-label="Copy key" title="Copy key">{icon("key")}</Button>
                      </div>
                    ) : <CreateKey onCreated={onChanged} />}
                  </Step>
                  <Step number={2} title="Choose a model" hint={model?.pricing ? <><span>{formatRate(model.pricing.input)}</span> <span>in</span>, <span>{formatRate(model.pricing.output)}</span> <span>out per 1M tokens</span></> : null}>
                    <LegacySelect
                      aria-label="Model"
                      className="max-w-md"
                      disabled={!callable.length}
                      value={model?.id || ""}
                      onChange={(event) => setModelId(event.target.value)}
                      placeholder={modelsLoading ? "Loading models…" : "No model available"}
                      options={callable.map((entry) => ({ value: entry.id, label: entry.id }))}
                    />
                  </Step>
                  <Step number={3} title={client.title} hint={client.hint}>
                    {client.fields ? (
                      <dl className="divide-y rounded-md border bg-control">
                        {[["Base URL", "baseUrl"], ["API key", "key"], ["Model", "model"]].map(([label, field]) => (
                          <div key={field} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-2 py-1 pl-3 pr-1">
                            <dt className="text-sm text-muted-foreground">{label}</dt>
                            <dd className="truncate font-mono text-xs" data-i18n-skip="true">{shown[field]}</dd>
                            <Button variant="ghost" size="icon-sm" onClick={() => copy(real[field], field)} aria-label={`Copy ${label}`} title="Copy">{icon(field)}</Button>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <div className="terminal-block relative">
                        <pre className="overflow-x-auto py-3.5 pl-4 pr-12" data-i18n-skip="true" tabIndex={0}><code>{client.build(shown)}</code></pre>
                        <button
                          type="button"
                          onClick={() => copy(client.build(real), client.id)}
                          aria-label="Copy snippet with the full key"
                          title="Copy snippet with the full key"
                          className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-md bg-[var(--code)] text-white/80 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 [&_svg]:size-4"
                        >
                          {icon(client.id)}
                        </button>
                      </div>
                    )}
                    {selectedKey ? <p className="mt-2 text-xs text-muted-foreground">The key is hidden here. What you copy has the full key.</p> : null}
                  </Step>
                  <Step number={4} last title="Check that it answers" hint="Sends one short message with this key and model. It is charged like any other call.">
                    <TestCall apiKey={selectedKey?.key} model={model} onAnswered={onChanged} />
                  </Step>
                </ol>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      ) : null}
    </section>
  );
}

ConnectGuide.propTypes = {
  keys: PropTypes.arrayOf(PropTypes.object).isRequired,
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  /** A key was made or a call answered: the page's figures are out of date. */
  onChanged: PropTypes.func.isRequired,
};
