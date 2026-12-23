"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Check, Copy } from "lucide-react";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import { API_KEY_NAME_MAX_LENGTH } from "@/shared/constants/apiKeys.js";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";
import QuickStartPanel from "./QuickStartPanel";
import { fetchJson } from "./format";

function Step({ number, title, state, children }) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4 border-b py-6 first:pt-0 last:border-b-0 last:pb-0">
      <span
        aria-hidden
        className={cn(
          "flex size-7 items-center justify-center rounded-full text-[13px] font-semibold",
          state === "next" ? "bg-secondary text-muted-foreground" : "bg-primary text-primary-foreground",
        )}
      >
        {state === "done" ? <Check className="size-4" /> : number}
      </span>
      <div className="min-w-0">
        <h3 className={cn("text-base font-semibold leading-7", state === "next" && "text-muted-foreground")}>
          {title}
          {state === "done" ? <span className="sr-only"> (done)</span> : null}
        </h3>
        {children}
      </div>
    </li>
  );
}
Step.propTypes = {
  number: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
  state: PropTypes.oneOf(["done", "now", "next"]).isRequired,
  children: PropTypes.node,
};

/** From a new account to the first answered call: a key, a client, a request. */
export default function FirstRun({ keys, onKeyCreated }) {
  const [name, setName] = useState("");
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { copied, copy } = useCopyToClipboard();
  const newKey = created?.key || "";
  // The new key is usable before the refreshed list arrives.
  const usableKeys = keys.length || !created ? keys : [created];
  const hasKey = usableKeys.length > 0;

  const createKey = async (event) => {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await fetchJson("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      setCreated({ id: result.id, name: result.name, key: result.key });
      await onKeyCreated();
    } catch (reason) {
      setError(reason.message || "The key was not created. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="first-run" className="min-w-0 rounded-xl border bg-card p-5 sm:p-6">
      <h2 id="first-run" className="text-lg font-semibold">Make your first call</h2>
      <p className="mt-1 text-sm text-muted-foreground">Any app that speaks the OpenAI or Anthropic API works here.</p>
      <ol className="mt-6">
        <Step number={1} title="Create a key" state={hasKey ? "done" : "now"}>
          {newKey ? (
            <>
              <div className="mt-2 flex items-center gap-2 rounded-lg bg-muted py-1 pl-3 pr-1">
                <code className="min-w-0 flex-1 select-all break-all font-mono text-[13px]" data-i18n-skip="true">{newKey}</code>
                <Button variant="outline" size="sm" onClick={() => copy(newKey, "new")}>
                  {copied === "new" ? <Check /> : <Copy />}
                  {copied === "new" ? "Copied" : "Copy key"}
                </Button>
              </div>
              <p className="mt-2 text-[13px] text-muted-foreground">Keep it private. You can copy it again on the API Keys page.</p>
            </>
          ) : hasKey ? null : (
            <form onSubmit={createKey} className="mt-2 flex max-w-md flex-col gap-2 sm:flex-row sm:items-start">
              <Input
                aria-label="Key name"
                className="min-w-0 flex-1"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="my-laptop"
                maxLength={API_KEY_NAME_MAX_LENGTH}
                error={error}
              />
              <Button type="submit" loading={saving} disabled={!name.trim()}>Create key</Button>
            </form>
          )}
        </Step>
        <Step number={2} title="Connect your app" state={hasKey ? "now" : "next"}>
          {hasKey ? (
            <QuickStartPanel keys={usableKeys} className="mt-3" />
          ) : (
            <p className="text-sm text-muted-foreground">Point it at the base URL with your key. Ready-made snippets appear here.</p>
          )}
        </Step>
        <Step number={3} title="Send a request" state={hasKey ? "now" : "next"}>
          <p className="text-sm text-muted-foreground" role={hasKey ? "status" : undefined}>
            {hasKey
              ? "Run the snippet above. This page changes as soon as the first answer arrives."
              : "Your first answered call turns this page into your dashboard."}
          </p>
        </Step>
      </ol>
    </section>
  );
}

FirstRun.propTypes = {
  keys: PropTypes.arrayOf(PropTypes.object).isRequired,
  onKeyCreated: PropTypes.func.isRequired,
};
