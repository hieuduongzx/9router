"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Plus, X } from "lucide-react";
import { Button } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button as IconButton } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { useNotificationStore } from "@/store/notificationStore";
import { requestJson } from "../request";

// Mirrors the server-side gate in /api/providers/[id]/overrides — client check is UX only
const BLOCKED_HEADERS = ["host", "content-length", "content-type", "connection", "transfer-encoding", "authorization", "cookie"];
const HEADER_NAME_RE = /^[A-Za-z0-9-]+$/;

let nextRowId = 0;
const newRow = (name, value) => ({ id: ++nextRowId, name, value });
const toRows = (headers) => Object.entries(headers).map(([name, value]) => newRow(name, value));

/** The headers Router2k sends to one provider: built-in ones plus the saved changes. */
export function useHeaderOverrides(providerId) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let cancelled = false;
    requestJson(`/api/providers/${providerId}/overrides`)
      .then((result) => { if (!cancelled) setData({ builtIn: result.builtinHeaders || {}, saved: result.headers || {} }); })
      .catch(() => { /* no headers to customise for this provider */ });
    return () => { cancelled = true; };
  }, [providerId]);
  const available = data !== null && Object.keys({ ...data.builtIn, ...data.saved }).length > 0;
  return available ? { ...data, setSaved: (saved) => setData((previous) => ({ ...previous, saved })) } : null;
}

/** Returns the changed headers, or throws with the first problem. */
function collectChanges(rows, builtIn) {
  const seen = new Set();
  const changes = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (!name) continue;
    if (!HEADER_NAME_RE.test(name)) throw new Error(`${name} isn't a valid header name. Use letters, digits and dashes.`);
    if (BLOCKED_HEADERS.includes(name.toLowerCase())) throw new Error(`Router2k sets ${name} itself, so it can't be changed here.`);
    if (seen.has(name.toLowerCase())) throw new Error(`${name} is in the list twice.`);
    seen.add(name.toLowerCase());
    // Only differences are saved, so a built-in value can still be updated with the app.
    if (row.value !== builtIn[name]) changes[name] = row.value;
  }
  return changes;
}

export default function CustomHeaders({ providerId, headers }) {
  const { builtIn, saved, setSaved } = headers;
  const notify = useNotificationStore();
  const [rows, setRows] = useState(() => toRows({ ...builtIn, ...saved }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setRow = (id, patch) => {
    setError("");
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      const changes = collectChanges(rows, builtIn);
      await requestJson(`/api/providers/${providerId}/overrides`, { method: "PUT", body: { headers: changes } }, "Could not save the headers");
      setSaved(changes);
      notify.success("Headers saved");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {rows.map((row) => {
          const name = row.name.trim();
          const isBuiltIn = name in builtIn;
          const changed = isBuiltIn && row.value !== builtIn[name];
          return (
            <li key={row.id} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[14rem_1fr_auto]">
              <Input
                className="font-mono text-[13px]"
                value={row.name}
                readOnly={isBuiltIn}
                onChange={(event) => setRow(row.id, { name: event.target.value })}
                placeholder="Header-Name"
                aria-label="Header name"
                spellCheck={false}
              />
              <Input
                className="col-start-1 font-mono text-[13px] sm:col-start-auto"
                value={row.value}
                onChange={(event) => setRow(row.id, { value: event.target.value })}
                placeholder="Value"
                aria-label={`Value of ${name || "the new header"}`}
                spellCheck={false}
              />
              <span className="col-start-2 row-start-1 flex w-20 justify-end sm:col-start-auto sm:row-start-auto">
                {changed ? (
                  <IconButton type="button" variant="ghost" size="sm" onClick={() => setRow(row.id, { value: builtIn[name] })} aria-label={`Reset ${name}`}>Reset</IconButton>
                ) : isBuiltIn ? (
                  <span className="pr-1 text-[13px] text-muted-foreground">Built in</span>
                ) : (
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setRows((previous) => previous.filter((entry) => entry.id !== row.id))}
                    aria-label={`Remove ${name || "this header"}`}
                  >
                    <X />
                  </IconButton>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        <IconButton type="button" size="sm" variant="ghost" onClick={() => setRows((previous) => [...previous, newRow("", "")])}><Plus />Add header</IconButton>
        <Button size="sm" variant="ghost" className="ml-auto" disabled={saving} onClick={() => { setError(""); setRows(toRows(builtIn)); }}>Restore defaults</Button>
        <Button size="sm" variant="outline" loading={saving} onClick={save}>Save headers</Button>
      </div>
    </div>
  );
}

CustomHeaders.propTypes = {
  providerId: PropTypes.string.isRequired,
  headers: PropTypes.shape({ builtIn: PropTypes.object, saved: PropTypes.object, setSaved: PropTypes.func }).isRequired,
};
