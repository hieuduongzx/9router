"use client";

import { useRef, useState } from "react";
import PropTypes from "prop-types";
import { Button, Modal } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/shared/utils/cn";
import { requestJson } from "../request";

const CONFIG = {
  codex: {
    title: "Add several Codex accounts",
    description: "Paste the accounts as JSON, or choose .json files. Each needs an accessToken; add refreshToken and idToken so it can stay signed in.",
    placeholder: `[
  {
    "accessToken": "eyJhbGc...",
    "refreshToken": "rt_...",
    "idToken": "eyJhbGc...",
    "email": "user@example.com"
  }
]`,
  },
  "grok-cli": {
    title: "Add several Grok CLI accounts",
    description: "Paste the accounts as JSON, or choose .json files. Each needs an access_token; add refresh_token and id_token so it can stay signed in.",
    placeholder: `[
  {
    "access_token": "eyJ0eXAi...",
    "refresh_token": "LZhriF9b...",
    "id_token": "eyJ0eXAi...",
    "email": "user@example.com"
  }
]`,
  },
};

export const BULK_IMPORT_PROVIDERS = new Set(Object.keys(CONFIG));

function parseAccounts(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    // Exports are often objects pasted one after another, without the surrounding array.
    try {
      parsed = JSON.parse(`[${trimmed.replace(/\}\s*,?\s*\{/g, "},{").replace(/,\s*$/, "")}]`);
    } catch {
      throw new Error(`This isn't valid JSON: ${error.message}`);
    }
  }
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed?.accounts)) return parsed.accounts;
  if (parsed && typeof parsed === "object") return [parsed];
  throw new Error("Paste a JSON object or an array of objects.");
}

/** Mounted while open, so every opening starts empty. */
export default function BulkImportModal({ providerId, onClose, onImported }) {
  const { title, description, placeholder } = CONFIG[providerId];
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);

  const readFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((file) => file.name.endsWith(".json") || file.type === "application/json");
    setError("");
    setResult(null);
    if (files.length === 0) {
      setError("Choose .json files.");
      return;
    }
    try {
      const accounts = (await Promise.all(files.map(async (file) => parseAccounts(await file.text())))).flat();
      if (accounts.length === 0) throw new Error("There are no accounts in these files.");
      setText(JSON.stringify(accounts, null, 2));
      setLoaded(`Loaded ${accounts.length} accounts from ${files.length} files.`);
    } catch (readError) {
      setError(readError.message);
    }
  };

  const submit = async () => {
    setError("");
    setResult(null);
    setSubmitting(true);
    try {
      const accounts = parseAccounts(text);
      if (accounts.length === 0) throw new Error("There are no accounts in this text.");
      const data = await requestJson(`/api/oauth/${providerId}/bulk-import`, { method: "POST", body: { accounts } }, "Could not import the accounts");
      setResult(data);
      if (data.success > 0) onImported?.();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const failures = result?.results?.filter((entry) => !entry.ok) || [];

  return (
    <Modal
      isOpen
      onClose={submitting ? undefined : onClose}
      title={title}
      description={description}
      size="xl"
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>{result ? "Done" : "Cancel"}</Button>
          <Button onClick={submit} loading={submitting} disabled={!text.trim()}>Import accounts</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="bulk-import-json">Accounts (JSON)</Label>
            <Button type="button" size="sm" variant="outline" icon="upload_file" onClick={() => fileInput.current?.click()} disabled={submitting}>
              Choose files
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              multiple
              hidden
              onChange={(event) => { readFiles(event.target.files); event.target.value = ""; }}
            />
          </div>
          <Textarea
            id="bulk-import-json"
            className={cn("max-h-[45vh] min-h-60 resize-y font-mono text-[13px]", dragging && "border-ring ring-[3px] ring-ring/35")}
            placeholder={placeholder}
            spellCheck={false}
            value={text}
            disabled={submitting}
            onChange={(event) => { setText(event.target.value); setLoaded(""); }}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              if (event.dataTransfer?.files?.length > 0) {
                event.preventDefault();
                readFiles(event.dataTransfer.files);
              }
              setDragging(false);
            }}
          />
          <p className="text-[13px] text-muted-foreground" role="status">{loaded || "You can also drop files on the box."}</p>
        </div>

        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        {result ? (
          <Alert variant={result.failed > 0 ? "warning" : "success"}>
            <AlertDescription>
              <p>{result.failed > 0 ? `${result.success} added, ${result.failed} failed.` : `${result.success} added.`}</p>
              {failures.length > 0 ? (
                <ul className="max-h-40 w-full overflow-y-auto text-[13px]">
                  {failures.map((entry) => <li key={entry.index} className="break-words">{`Account ${entry.index + 1}: ${entry.error}`}</li>)}
                </ul>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
      </div>
    </Modal>
  );
}

BulkImportModal.propTypes = {
  providerId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
  onImported: PropTypes.func,
};
