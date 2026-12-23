"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, TriangleAlert } from "lucide-react";

import { Badge, ModelSelectModal, TerminalBlock } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { TOOL_HOSTS } from "@/shared/constants/mitmToolHosts";
import { cn } from "@/shared/utils/cn";
import { ModelInput, ToolIcon } from "../cli-tools/components/ToolLayout";
import SudoDialog from "./SudoDialog";

const ALIAS_ENDPOINT = "/api/cli-tools/antigravity-mitm/alias";

/** One app: its DNS switch and which model answers for each model the app asks for. */
export default function MitmToolPanel({
  tool,
  isExpanded,
  onToggle,
  serverRunning,
  dnsActive,
  hasCachedPassword,
  needsSudoPassword,
  isWin,
  activeProviders,
  hasActiveProviders,
  modelAliases = {},
  onDnsChange,
}) {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState("");
  const [pendingDnsAction, setPendingDnsAction] = useState(null);
  const [mappings, setMappings] = useState({});
  const [editingAlias, setEditingAlias] = useState(null);
  const savedRef = useRef({});

  const hosts = TOOL_HOSTS[tool.id] ?? [];
  const models = tool.defaultModels || [];
  const canRunWithoutPassword = isWin || hasCachedPassword || needsSudoPassword === false;
  const panelId = `mitm-${tool.id}`;
  const badge = !serverRunning
    ? { label: "Server stopped", variant: "default" }
    : dnsActive ? { label: "Intercepting", variant: "success" } : { label: "DNS off", variant: "warning" };

  useEffect(() => {
    if (!isExpanded) return undefined;
    let active = true;
    fetch(`${ALIAS_ENDPOINT}?tool=${tool.id}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Could not load the saved models"))))
      .then((data) => {
        if (!active || Object.keys(data.aliases || {}).length === 0) return;
        savedRef.current = data.aliases;
        setMappings(data.aliases);
      })
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [isExpanded, tool.id]);

  const saveMapping = async (alias, value) => {
    if ((savedRef.current[alias] || "") === value) return;
    const next = { ...mappings, [alias]: value };
    setMappings(next);
    setError("");
    setSaveState("Saving");
    try {
      const res = await fetch(ALIAS_ENDPOINT, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: tool.id, mappings: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The model was not saved");
      savedRef.current = next;
      setSaveState("Saved");
    } catch (err) {
      setSaveState("");
      setError(err.message);
    }
  };

  const doDnsAction = async (action, password) => {
    setLoading(true);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/cli-tools/antigravity-mitm", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: tool.id, action, sudoPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not change DNS");
      if (action === "enable") setNotice("Restart the app so it picks up the change.");
      setPendingDnsAction(null);
      onDnsChange?.(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleDns = () => {
    if (!serverRunning) return;
    const action = dnsActive ? "disable" : "enable";
    setError("");
    if (canRunWithoutPassword) doDnsAction(action, "");
    else setPendingDnsAction(action);
  };

  // While DNS is off nothing can be edited, so only the rows already mapped are worth showing.
  const shownModels = dnsActive ? models : models.filter((model) => mappings[model.alias]);

  return (
    <li>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="flex min-h-16 w-full items-center gap-4 px-5 py-3 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-6"
        >
          <ToolIcon tool={tool} />
          <span className="min-w-0 flex-1 text-sm font-semibold" data-i18n-skip="true">{tool.name}</span>
          <Badge variant={badge.variant} dot>{badge.label}</Badge>
          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isExpanded && "rotate-180")} />
        </button>
      </h3>

      {isExpanded ? (
        <div id={panelId} className="grid gap-5 border-t px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {dnsActive
                ? "This machine's hosts file sends the app to Router2k. Turning DNS off removes those lines."
                : "Turning DNS on adds lines to this machine's hosts file, so the app talks to Router2k instead of its own servers."}
            </p>
            <Button type="button" variant={dnsActive ? "outline" : "default"} onClick={toggleDns} disabled={!serverRunning || loading} className="self-start">
              {loading ? <Loader2 aria-hidden className="animate-spin" /> : null}
              <span>{dnsActive ? "Turn DNS off" : "Turn DNS on"}</span>
            </Button>
          </div>

          {!serverRunning ? <p className="text-sm">Start the interception server first.</p> : null}
          {notice ? <Alert variant="warning" role="status"><TriangleAlert aria-hidden /><AlertDescription>{notice}</AlertDescription></Alert> : null}
          {error && !pendingDnsAction ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}

          {hosts.length ? (
            <details className="group">
              <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                <ChevronDown aria-hidden className="size-4 -rotate-90 text-muted-foreground transition-transform group-open:rotate-0" />
                <span>Edit the hosts file yourself</span>
              </summary>
              <TerminalBlock className="mt-3 max-w-xl" prompt="" command={hosts.map((host) => `127.0.0.1 ${host}`).join("\n")} />
            </details>
          ) : null}

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h4 className="text-base font-semibold">Models</h4>
              <span role="status" className="text-[13px] text-muted-foreground">{saveState}</span>
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {dnsActive
                ? "Choose which of your models answers for each model the app asks for. Leave a row empty to send it to the vendor. Changes save by themselves."
                : "Turn DNS on to choose which of your models answer."}
            </p>
            {shownModels.length ? (
              <ul className="mt-3 divide-y border-y">
                {shownModels.map((model) => (
                  <li key={model.alias} className="grid gap-2 py-2.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center sm:gap-6">
                    <span className="min-w-0 break-words text-sm" data-i18n-skip="true">{model.name}</span>
                    <fieldset
                      disabled={!dnsActive}
                      className="min-w-0 disabled:opacity-60"
                      onBlur={(event) => {
                        if (event.target.tagName === "INPUT") saveMapping(model.alias, event.target.value);
                      }}
                    >
                      <ModelInput
                        label={model.name}
                        value={mappings[model.alias] || ""}
                        onChange={(value) => {
                          setMappings((current) => ({ ...current, [model.alias]: value }));
                          if (!value) saveMapping(model.alias, "");
                        }}
                        onPick={() => setEditingAlias(model.alias)}
                        canPick={hasActiveProviders && dnsActive}
                      />
                    </fieldset>
                  </li>
                ))}
              </ul>
            ) : models.length ? null : (
              <p className="mt-3 text-sm text-muted-foreground">This app has no models to map yet.</p>
            )}
          </div>
        </div>
      ) : null}

      {pendingDnsAction ? (
        <SudoDialog
          reason="Used to change the hosts file and clear the DNS cache."
          error={error}
          loading={loading}
          onCancel={() => { setPendingDnsAction(null); setError(""); }}
          onConfirm={(password) => doDnsAction(pendingDnsAction, password)}
        />
      ) : null}
      {editingAlias ? (
        <ModelSelectModal
          isOpen
          onClose={() => setEditingAlias(null)}
          onSelect={(model) => {
            if (!model.isPlaceholder) saveMapping(editingAlias, model.value);
          }}
          selectedModel={mappings[editingAlias] || null}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title={`Model for ${models.find((model) => model.alias === editingAlias)?.name || editingAlias}`}
        />
      ) : null}
    </li>
  );
}
