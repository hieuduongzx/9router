"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { Check, Loader2, Minus, TriangleAlert } from "lucide-react";

import { Badge, ConfirmModal, Skeleton } from "@/shared/components";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import ApiKeySelect from "../cli-tools/components/ApiKeySelect";
import { Field } from "../cli-tools/components/ToolLayout";
import SudoDialog from "./SudoDialog";

const ENDPOINT = "/api/cli-tools/antigravity-mitm";
const DEFAULT_MITM_ROUTER_BASE = "http://localhost:20128";

const ACTION_REASONS = {
  start: "Used to install the certificate and listen on port 443.",
  stop: "Used to stop the server and restore DNS.",
  "trust-cert": "Used to add the certificate to the system trust store.",
};

function StatusLine({ ok, label, detail }) {
  return (
    <li className="flex items-start gap-3 py-3">
      {ok
        ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
        : <Minus aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-[13px] text-muted-foreground">{detail}</p>
      </div>
    </li>
  );
}

/** Certificate and interception server. DNS is switched per app in MitmToolPanel. */
export default function MitmServerPanel({ apiKeys, cloudEnabled, onStatusChange }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [selectedApiKey, setSelectedApiKey] = useState("");
  const [actionError, setActionError] = useState(null);
  const [mitmRouterBaseUrl, setMitmRouterBaseUrl] = useState(DEFAULT_MITM_ROUTER_BASE);
  const [port443Conflict, setPort443Conflict] = useState(null);
  const urlId = useId();
  const keyId = useId();

  const isWin = status?.isWin === true;
  const canRunWithoutPassword = isWin || status?.hasCachedPassword || status?.needsSudoPassword === false;
  const needsAdmin = isWin && status?.isAdmin === false;
  const isRunning = Boolean(status?.running);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(ENDPOINT);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not read the server status");
      setStatus(data);
      if (data.mitmRouterBaseUrl) setMitmRouterBaseUrl(data.mitmRouterBaseUrl);
      onStatusChange?.(data);
    } catch (error) {
      setStatus({ running: false, certExists: false, dnsStatus: {} });
      setActionError(error.message);
    }
  }, [onStatusChange]);

  useEffect(() => {
    queueMicrotask(fetchStatus);
  }, [fetchStatus]);

  const request = (action, password, forceKillPort443) => {
    const send = (method, body) => fetch(ENDPOINT, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (action === "trust-cert") return send("PATCH", { action: "trust-cert", sudoPassword: password });
    if (action === "stop") return send("DELETE", { sudoPassword: password });
    const apiKey = selectedApiKey?.trim()
      || (apiKeys?.length > 0 ? apiKeys[0].key : null)
      || (!cloudEnabled ? "sk_9router" : null);
    return send("POST", {
      apiKey,
      sudoPassword: password,
      mitmRouterBaseUrl: mitmRouterBaseUrl.trim() || DEFAULT_MITM_ROUTER_BASE,
      forceKillPort443,
    });
  };

  const doAction = async (action, password, forceKillPort443 = false) => {
    setLoading(true);
    setActionError(null);
    try {
      const res = await request(action, password, forceKillPort443);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.code === "PORT_443_BUSY" && data.portOwner) {
          setPendingAction(null);
          setPort443Conflict({ owner: data.portOwner, password });
          return;
        }
        setActionError(data.error || "The server refused the action");
        return;
      }
      setPendingAction(null);
      setPort443Conflict(null);
      await fetchStatus();
    } catch (error) {
      setActionError(error.message || "Network error");
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (action) => {
    setActionError(null);
    if (!status) return;
    if (canRunWithoutPassword) doAction(action, "");
    else setPendingAction(action);
  };

  if (!status) return <Skeleton className="h-96 rounded-xl" />;

  return (
    <section className="min-w-0 rounded-xl border bg-card" aria-labelledby="mitm-server-title">
      <div className="px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="mitm-server-title" className="text-lg font-semibold">Interception server</h2>
          <Badge variant={isRunning ? "success" : "default"} dot>{isRunning ? "Running" : "Stopped"}</Badge>
        </div>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
          The app&apos;s request goes to this machine on port 443 instead of the vendor. Router2k answers it with the model you mapped and passes everything else on.
        </p>
      </div>

      <ul className="mx-5 mt-4 grid border-y sm:mx-6 sm:grid-cols-3 sm:gap-6">
        <StatusLine ok={status.certExists} label="Certificate" detail={status.certExists ? "Created" : "Created on first start"} />
        <StatusLine ok={status.certTrusted} label="System trust" detail={status.certTrusted ? "Trusted by this system" : "Not trusted yet"} />
        <StatusLine ok={isRunning} label="Port 443" detail={isRunning ? "Listening" : "Not listening"} />
      </ul>

      <div className="divide-y px-5 sm:px-6">
        <Field label="Router2k address" hint={isRunning ? "Stop the server to change it." : "Where intercepted requests are sent."} htmlFor={urlId}>
          <Input
            id={urlId}
            type="url"
            value={mitmRouterBaseUrl}
            onChange={(event) => setMitmRouterBaseUrl(event.target.value)}
            placeholder={DEFAULT_MITM_ROUTER_BASE}
            disabled={isRunning}
            spellCheck={false}
            className="font-mono text-[13px] md:text-[13px]"
          />
        </Field>
        {!isRunning ? (
          <Field label="API key" hint="Intercepted requests are counted on this key." htmlFor={keyId}>
            <ApiKeySelect id={keyId} value={selectedApiKey} onChange={setSelectedApiKey} apiKeys={apiKeys} />
          </Field>
        ) : null}
      </div>

      <div className="grid gap-4 border-t px-5 py-4 sm:px-6">
        {needsAdmin ? (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            <AlertTitle className="line-clamp-none">Administrator rights needed</AlertTitle>
            <AlertDescription>Restart Router2k as Administrator to use interception on Windows.</AlertDescription>
          </Alert>
        ) : null}
        {actionError && !pendingAction ? (
          <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={isRunning ? "outline" : "default"}
            onClick={() => handleAction(isRunning ? "stop" : "start")}
            disabled={loading || (!isRunning && needsAdmin)}
          >
            {loading ? <Loader2 aria-hidden className="animate-spin" /> : null}
            <span>{isRunning ? "Stop server" : "Start server"}</span>
          </Button>
          {status.certExists && !status.certTrusted ? (
            <Button type="button" variant="outline" onClick={() => handleAction("trust-cert")} disabled={loading}>Trust certificate</Button>
          ) : null}
        </div>
        <p className="max-w-[70ch] text-[13px] text-muted-foreground">
          {isRunning
            ? "Nothing is intercepted until you turn on DNS for an app below."
            : "Starting creates a root certificate, adds it to this system's trust store and opens port 443."}
        </p>
      </div>

      {pendingAction ? (
        <SudoDialog
          reason={ACTION_REASONS[pendingAction]}
          error={actionError}
          loading={loading}
          onCancel={() => { setPendingAction(null); setActionError(null); }}
          onConfirm={(password) => doAction(pendingAction, password)}
        />
      ) : null}
      <ConfirmModal
        isOpen={Boolean(port443Conflict)}
        onClose={() => setPort443Conflict(null)}
        onConfirm={() => doAction("start", port443Conflict?.password || "", true)}
        title="Port 443 is in use"
        message={port443Conflict
          ? `${port443Conflict.owner.name} (PID ${port443Conflict.owner.pid}) is using port 443. Ending it may lose unsaved work or stop a web server on this machine.`
          : ""}
        confirmText="End it and start"
        loading={loading}
      />
    </section>
  );
}
