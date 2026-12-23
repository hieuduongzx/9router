"use client";

import { useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";

import { Badge, TerminalBlock } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Field } from "../cli-tools/components/ToolLayout";
import HeadroomExtras from "./HeadroomExtras";
import { DEFAULT_HEADROOM_URL } from "./useHeadroomStatus";

export function HeadroomStatusBadge({ status }) {
  if (status.restricted) return null;
  if (status.loading) return <Badge>Checking</Badge>;
  if (status.error) return <Badge variant="error" dot>Status unknown</Badge>;
  if (status.running) return <Badge variant="success" dot>Running</Badge>;
  if (status.localUrl === false) return <Badge variant="warning" dot>Not reachable</Badge>;
  return status.installed ? <Badge variant="warning" dot>Stopped</Badge> : <Badge>Not installed</Badge>;
}

function setupHint(status, isAdmin) {
  if (status.running) return null;
  if (status.restricted) return "Your administrator runs this service. While it is off, your requests are sent uncompressed.";
  if (!isAdmin) return "Requests are sent uncompressed until this service runs. Ask your administrator to start it.";
  if (status.localUrl === false) return "This service is on another machine. Start it there, then check again.";
  if (status.canStart) return "Installed, but not running. Requests are sent uncompressed until you start it.";
  if (!status.python) return "Install Python 3.10 or newer on this server, then check again.";
  return "Run one of these on this server, then check again. Use the second if Python refuses to install packages system-wide.";
}

/** Where the compression service is, whether it runs, and for administrators how to run it. */
export default function HeadroomSettings({ url, onSaveUrl, status, refresh, isAdmin }) {
  const [draftUrl, setDraftUrl] = useState(url);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const isLocal = status.localUrl !== false;
  const managed = isLocal && Boolean(status.managedPid);
  const hint = status.loading || status.error ? null : setupHint(status, isAdmin);
  const needsInstall = isAdmin && !status.loading && !status.error && !status.running && isLocal && !status.canStart && status.python;

  const saveUrl = async () => {
    const next = draftUrl.trim() || DEFAULT_HEADROOM_URL;
    setDraftUrl(next);
    if (next === url) return;
    if (await onSaveUrl(next)) refresh();
  };

  const act = async (action) => {
    setBusy(action);
    setError("");
    try {
      const res = await fetch(`/api/headroom/${action}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The action failed");
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="divide-y border-t">
      {isAdmin ? (
        <Field label="Service address" hint="Messages from every account are sent to this address to be shortened. Use only a service you trust." htmlFor="headroom-url">
          <Input
            id="headroom-url"
            data-i18n-skip="true"
            className="max-w-md font-mono text-[13px]"
            value={draftUrl}
            placeholder={DEFAULT_HEADROOM_URL}
            onChange={(event) => setDraftUrl(event.target.value)}
            onBlur={saveUrl}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
          />
        </Field>
      ) : null}
      <Field label="Service">
        <div className="mb-2 flex flex-wrap items-center gap-2 empty:hidden">
          {isAdmin && managed ? (
            <Button type="button" variant="outline" onClick={() => act("stop")} disabled={Boolean(busy)}>
              {busy === "stop" ? <Loader2 aria-hidden className="animate-spin" /> : null}
              <span>Stop service</span>
            </Button>
          ) : null}
          {isAdmin && !status.running && !managed && isLocal && status.canStart ? (
            <Button type="button" variant="outline" onClick={() => act("start")} disabled={Boolean(busy)}>
              {busy === "start" ? <Loader2 aria-hidden className="animate-spin" /> : null}
              <span>Start service</span>
            </Button>
          ) : null}
          {status.restricted ? null : (
            <Button type="button" variant="outline" onClick={refresh} disabled={status.loading || Boolean(busy)}>Check again</Button>
          )}
          {isAdmin && status.running ? (
            <Button asChild variant="ghost">
              <a href="/api/headroom/proxy/dashboard" target="_blank" rel="noreferrer">
                <span>Open its dashboard</span>
                <ExternalLink aria-hidden />
              </a>
            </Button>
          ) : null}
        </div>
        {hint ? <p className="max-w-[65ch] py-2 text-[13px] text-muted-foreground">{hint}</p> : null}
        {needsInstall ? (
          <div className="mt-1 grid max-w-xl gap-2">
            <TerminalBlock command={'pip install "headroom-ai[proxy]"'} />
            <TerminalBlock command={'pipx install "headroom-ai[proxy]"'} />
          </div>
        ) : null}
        {error || status.error ? (
          <Alert variant="destructive" className="mt-3"><AlertDescription>{error || status.error}</AlertDescription></Alert>
        ) : null}
      </Field>
      {isAdmin && isLocal && status.installed ? <HeadroomExtras running={Boolean(status.running)} refresh={refresh} /> : null}
    </div>
  );
}
