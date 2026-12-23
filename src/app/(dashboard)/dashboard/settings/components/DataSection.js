"use client";

import { useRef, useState } from "react";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { NumberSetting, RiskNote, SettingGroup, SettingRow, StatusLine, ToggleSetting } from "./SettingRow";

const PASSWORD_HEADER = "x-9r-password";

function downloadJson(payload) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `Router2k-backup-${new Date().toISOString().replace(/[.:]/g, "-")}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function DataSection({ settings, change, load }) {
  const fileRef = useRef(null);
  // `file` is set only for a restore; both paths re-ask for the password.
  const [auth, setAuth] = useState(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [status, setStatus] = useState(null);

  const ask = (mode, file = null) => {
    setPassword("");
    setDialogError("");
    setStatus(null);
    setAuth({ mode, file });
  };

  const backup = async () => {
    const response = await fetch("/api/settings/database", { headers: { [PASSWORD_HEADER]: password } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The backup could not be created");
    downloadJson(data);
    return "Backup downloaded";
  };

  const restore = async () => {
    let payload;
    try {
      payload = JSON.parse(await auth.file.text());
    } catch {
      throw new Error("This file is not a Router2k backup.");
    }
    const response = await fetch("/api/settings/database", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The backup could not be restored");
    await load();
    return "Backup restored";
  };

  const confirm = async (event) => {
    event?.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setDialogError("");
    try {
      setStatus({ type: "success", message: await (auth.mode === "restore" ? restore() : backup()) });
      setAuth(null);
    } catch (failure) {
      setDialogError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  const restoring = auth?.mode === "restore";
  const recording = settings.enableObservability === true;

  return (
    <>
      <SettingGroup title="What is recorded">
        <ToggleSetting
          title="Record request details"
          description="Keep each request and its answer so you can open it in Activity. Usage and cost are counted either way."
          checked={recording}
          onChange={(next) => change({ enableObservability: next })}
          note={
            settings.enableRequestLogs ? (
              <RiskNote>ENABLE_REQUEST_LOGS is set on the server, so details are recorded whatever you choose here. Unset it and restart to change that.</RiskNote>
            ) : recording ? (
              <RiskNote>Prompts and answers are stored in the database. Administrators can read them.</RiskNote>
            ) : null
          }
        />
        <NumberSetting
          title="Request details to keep"
          description="The oldest are dropped once there are more than this."
          min={1}
          max={100000}
          unit="requests"
          value={Number(settings.observabilityMaxRecords) || 1000}
          onCommit={(count) => change({ observabilityMaxRecords: count })}
        />
        <NumberSetting
          title="Usage history to keep"
          description="Older rows are deleted for good when the server starts and once a day. Use 0 to keep everything."
          min={0}
          max={36500}
          unit="days"
          value={Number.isFinite(Number(settings.usageRetentionDays)) ? Number(settings.usageRetentionDays) : 180}
          onCommit={(days) => change({ usageRetentionDays: days })}
        />
      </SettingGroup>

      <SettingGroup title="Backup">
        <SettingRow
          title="Database"
          description={
            <>
              <code className="break-all font-mono text-[13px]">~/.9router/db/data.sqlite</code>
              <span className="mt-1 block">Or inside DATA_DIR, if that is set. Moving it needs a restart.</span>
            </>
          }
        />
        <SettingRow
          title="Download a backup"
          description="One JSON file with settings, connections, routes, accounts and keys."
          note={<RiskNote>The file holds working credentials. Store it like a password.</RiskNote>}
          stack
        >
          <Button variant="outline" icon="download" onClick={() => ask("backup")}>Download backup</Button>
        </SettingRow>
        <SettingRow title="Restore a backup" description="Replaces what is on this server with the contents of a backup file." stack>
          <Button variant="outline" icon="upload" onClick={() => fileRef.current?.click()}>Choose file</Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Backup file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) ask("restore", file);
            }}
          />
        </SettingRow>
        {status ? <div className="px-5 py-4 sm:px-6"><StatusLine status={status} /></div> : null}
      </SettingGroup>

      <Modal
        isOpen={Boolean(auth)}
        onClose={() => !busy && setAuth(null)}
        title={restoring ? "Restore this backup?" : "Download a backup"}
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={busy} onClick={() => setAuth(null)}>Cancel</Button>
            <Button variant={restoring ? "danger" : "primary"} loading={busy} disabled={!password} onClick={confirm}>
              {restoring ? "Replace everything" : "Download backup"}
            </Button>
          </>
        }
      >
        <form onSubmit={confirm} className="flex flex-col gap-4">
          {restoring ? (
            <Alert variant="destructive">
              <AlertTitle>Current data is lost</AlertTitle>
              <AlertDescription>
                <p>
                  Settings, connections, routes, rates and API keys on this server are deleted and replaced with{" "}
                  <span className="break-all font-medium">{auth.file.name}</span>. Accounts and balances are replaced too if the file contains them.
                </p>
              </AlertDescription>
            </Alert>
          ) : null}
          <Input
            label="Your password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={dialogError || undefined}
            autoFocus
          />
        </form>
      </Modal>
    </>
  );
}
