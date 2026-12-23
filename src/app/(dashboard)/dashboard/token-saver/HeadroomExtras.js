"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { ConfirmModal, Toggle } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Field } from "../cli-tools/components/ToolLayout";

const DEFAULT_TIMEOUT_MS = 3000;
const EXTRAS = [
  { id: "code", setting: "headroomCodeAware", name: "Code compression", text: "Shortens source code by its structure instead of as plain text." },
  { id: "ml", setting: "headroomKompress", name: "Compression model", text: "Shortens prose with a local model. Downloads about 1 GB." },
];

async function patchSettings(patch) {
  const res = await fetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The setting was not saved");
}

/** Server-wide Headroom options: optional packages and the time limit. Administrators only. */
export default function HeadroomExtras({ running, refresh }) {
  const [installed, setInstalled] = useState(null);
  const [active, setActive] = useState({ code: false, ml: true });
  const [timeoutMs, setTimeoutMs] = useState("");
  const [savedTimeout, setSavedTimeout] = useState(null);
  const [busy, setBusy] = useState("");
  const [log, setLog] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null);
  const poll = useRef(null);

  const stopPolling = useCallback(() => {
    clearInterval(poll.current);
    poll.current = null;
  }, []);
  useEffect(() => stopPolling, [stopPolling]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [extrasRes, settingsRes] = await Promise.all([
          fetch("/api/headroom/extras", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
        ]);
        if (!extrasRes.ok || !settingsRes.ok) throw new Error("The add-ons could not be read");
        const [extras, settings] = await Promise.all([extrasRes.json(), settingsRes.json()]);
        if (cancelled) return;
        setInstalled(extras.extras || {});
        setActive({ code: settings.headroomCodeAware === true, ml: settings.headroomKompress !== false });
        const saved = settings.headroomTimeoutMs || DEFAULT_TIMEOUT_MS;
        setSavedTimeout(saved);
        setTimeoutMs(String(saved));
      } catch (err) {
        if (!cancelled) {
          setInstalled({});
          setError(err.message);
        }
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const changePackage = async (method, id) => {
    setConfirm(null);
    setBusy(id);
    setError("");
    setLog("");
    const readLog = async () => {
      try {
        const data = await (await fetch("/api/headroom/extras?log=1", { cache: "no-store" })).json();
        if (typeof data.log === "string") setLog(data.log);
      } catch { /* the next poll tries again */ }
    };
    stopPolling();
    poll.current = setInterval(readLog, 1500);
    try {
      const res = await fetch("/api/headroom/extras", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extras: [id] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || (method === "POST" ? "The add-on was not installed" : "The add-on was not removed"));
      if (data.extras) setInstalled(data.extras);
    } catch (err) {
      setError(err.message);
    } finally {
      stopPolling();
      setBusy("");
    }
  };

  // The service reads these flags only when it starts, so a change restarts it.
  const toggle = async (extra, value) => {
    setBusy(extra.id);
    setError("");
    try {
      await patchSettings({ [extra.setting]: value });
      setActive((current) => ({ ...current, [extra.id]: value }));
      if (running) {
        const res = await fetch("/api/headroom/restart", { method: "POST" });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Saved, but the service did not restart");
        await refresh();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const saveTimeout = async () => {
    const raw = Math.round(Number(timeoutMs));
    const next = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
    setTimeoutMs(String(next));
    if (next === savedTimeout) return;
    setError("");
    try {
      await patchSettings({ headroomTimeoutMs: next });
      setSavedTimeout(next);
    } catch (err) {
      setError(err.message);
      setTimeoutMs(String(savedTimeout));
    }
  };

  return (
    <>
      <Field label="Add-ons" hint="For everyone on this server. Changes restart the service.">
        {installed === null ? <Skeleton className="h-16 w-full" /> : (
          <ul className="divide-y">
            {EXTRAS.map((extra) => (
              <li key={extra.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-sm">{extra.name}</p>
                  <p className="text-[13px] text-muted-foreground">{extra.text}</p>
                </div>
                {installed[extra.id] ? (
                  <div className="flex items-center gap-3">
                    <Button type="button" variant="ghost" onClick={() => setConfirm({ method: "DELETE", id: extra.id })} disabled={Boolean(busy)}>Remove</Button>
                    <Toggle checked={active[extra.id]} onChange={(value) => toggle(extra, value)} disabled={Boolean(busy)} ariaLabel={extra.name} />
                  </div>
                ) : (
                  <Button type="button" variant="outline" disabled={Boolean(busy)}
                    onClick={() => (extra.id === "ml" ? setConfirm({ method: "POST", id: extra.id }) : changePackage("POST", extra.id))}>
                    {busy === extra.id ? <Loader2 aria-hidden className="animate-spin" /> : null}
                    <span>Install</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {log && (busy || error) ? (
          <pre data-i18n-skip="true" className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted p-3 font-mono text-xs">{log}</pre>
        ) : null}
        {error ? <Alert variant="destructive" className="mt-3"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </Field>
      <Field label="Time limit" hint="In milliseconds. After this, the request is sent uncompressed." htmlFor="headroom-timeout">
        <Input id="headroom-timeout" type="number" min={1} className="max-w-40" value={timeoutMs} disabled={savedTimeout === null}
          onChange={(event) => setTimeoutMs(event.target.value)} onBlur={saveTimeout} />
      </Field>
      <ConfirmModal
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => changePackage(confirm.method, confirm.id)}
        title={confirm?.method === "DELETE" ? "Remove add-on" : "Install compression model"}
        message={confirm?.method === "DELETE"
          ? "This uninstalls the add-on and its packages from this server."
          : "This downloads about 1 GB to this server and can take several minutes."}
        confirmText={confirm?.method === "DELETE" ? "Remove add-on" : "Download and install"}
        variant={confirm?.method === "DELETE" ? "danger" : "primary"}
      />
    </>
  );
}
