"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Toggle } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { notify } from "@/store/notificationStore";
import { Field } from "../cli-tools/components/ToolLayout";

const DEFAULT_MIN_CHARS = 25000;

/** The account's own switch and threshold, plus the package that does the work on this server. */
export default function PxpipeControls({ status, health, onChanged }) {
  const [minChars, setMinChars] = useState(String(status.minChars ?? DEFAULT_MIN_CHARS));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async (key, task) => {
    setBusy(key);
    setError("");
    try {
      await task();
      await onChanged({ checkHealth: key !== "stop" });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const saveSetting = (patch) => run("setting", async () => {
    const res = await fetch("/api/token-saver", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The setting was not saved");
    notify.success("Saved");
  });

  const packageAction = (endpoint) => run(endpoint, async () => {
    const res = await fetch(`/api/pxpipe/${endpoint}`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "The action failed");
  });

  const action = (endpoint, label, variant = "outline") => (
    <Button type="button" variant={variant} onClick={() => packageAction(endpoint)} disabled={Boolean(busy) || status.installing}>
      {busy === endpoint || (endpoint === "install" && status.installing) ? <Loader2 aria-hidden className="animate-spin" /> : null}
      <span>{label}</span>
    </Button>
  );

  return (
    <section className="rounded-xl border bg-card" aria-label="PXPIPE settings">
      <div className="divide-y px-5 py-1 sm:px-6">
        <div className="flex items-start justify-between gap-6 py-4">
          <div>
            <p className="text-sm font-semibold">Use PXPIPE for my requests</p>
            <p className="mt-1 max-w-[65ch] text-[13px] text-muted-foreground">
              Turns long prompt text into images, which some models bill for less. Small print can be misread, so keep it off when exact wording matters. Experimental.
            </p>
          </div>
          <Toggle
            checked={Boolean(status.enabled)}
            onChange={(enabled) => saveSetting({ pxpipeEnabled: enabled })}
            disabled={!status.installed || Boolean(busy)}
            ariaLabel="Use PXPIPE for my requests"
          />
        </div>
        <Field label="Smallest prompt" hint="In characters. Shorter prompts are sent as text." htmlFor="pxpipe-min-chars">
          <Input
            id="pxpipe-min-chars"
            type="number"
            min={0}
            value={minChars}
            onChange={(event) => setMinChars(event.target.value)}
            onBlur={() => {
              const next = Math.max(0, Number(minChars) || DEFAULT_MIN_CHARS);
              setMinChars(String(next));
              if (next !== status.minChars) saveSetting({ pxpipeMinChars: next });
            }}
            className="max-w-40"
          />
        </Field>
        <Field
          label="Package"
          hint={status.installed ? "Installing again updates it to the latest version." : "Installs the npm package pxpipe-proxy on this server. It can take a few minutes."}
        >
          <div className="flex flex-wrap gap-2">
            {!status.installed ? action("install", "Install", "default") : (
              <>
                {status.running ? <>{action("stop", "Stop")}{action("restart", "Restart")}</> : action("start", "Start", "default")}
                {action("install", "Reinstall")}
              </>
            )}
          </div>
          {health?.checks?.length ? (
            <ul className="mt-3 grid gap-1 text-[13px]">
              {health.checks.map((check) => (
                <li key={check.id} className="flex gap-2">
                  <span className={check.ok ? "text-success" : "text-destructive"}>{check.ok ? "Passed" : "Failed"}</span>
                  <span className="text-muted-foreground">{check.label}{check.detail ? `: ${check.detail}` : ""}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Field>
      </div>
      {error || health?.error ? (
        <div className="px-5 pb-5 sm:px-6">
          <Alert variant="destructive"><AlertDescription>{error || health.error}</AlertDescription></Alert>
        </div>
      ) : null}
    </section>
  );
}
