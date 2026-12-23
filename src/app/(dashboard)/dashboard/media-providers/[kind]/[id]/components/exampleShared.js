"use client";

import { useEffect, useId, useState } from "react";
import PropTypes from "prop-types";
import { Check, Copy, Download, LoaderCircle, Play } from "lucide-react";

import { Card, Select } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { Checkbox } from "@/shared/components/ui/checkbox";

export { KIND_EXAMPLE_CONFIG } from "./exampleConfig";

const maskKey = (key) => `${key.slice(0, 8)}${"•".repeat(12)}`;

/** Keeps a value with an apostrophe intact inside a single-quoted shell argument. */
export const shellQuote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;

/** Replaces base64 payloads with their size, so a JSON response stays readable. */
export function shortenBase64(value) {
  if (Array.isArray(value)) return value.map(shortenBase64);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        (key === "b64_json" || key === "audio") && typeof item === "string" && item.length > 100 ? `<${item.length} chars base64>` : shortenBase64(item),
      ]),
    );
  }
  if (typeof value === "string" && value.length > 100 && /^data:[^,]+,/.test(value)) return `<${value.length} chars data URI>`;
  return value;
}

/** Throws the message a failed gateway call carries. */
export async function assertOk(response) {
  if (response.ok) return;
  const text = await response.text().catch(() => "");
  let body = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Plain text error.
  }
  const message = body?.error?.message || body?.error || body;
  throw new Error(typeof message === "string" && message ? message.slice(0, 500) : `The request failed with status ${response.status}`);
}

/** The first active API key, this server's address, and the state of one run. */
export function useTryIt() {
  const [apiKey, setApiKey] = useState("");
  const [address, setAddress] = useState("");
  const [state, setState] = useState({ running: false, error: "", latency: null });

  useEffect(() => {
    let alive = true;
    fetch("/api/keys")
      .then((response) => response.json())
      .then((body) => {
        if (!alive) return;
        setAddress(window.location.origin);
        setApiKey((body.keys || []).find((key) => key.isActive !== false)?.key || "");
      })
      .catch(() => alive && setAddress(window.location.origin));
    return () => {
      alive = false;
    };
  }, []);

  /** `work` gets the auth headers and throws to fail. */
  const run = async (work) => {
    setState({ running: true, error: "", latency: null });
    const start = Date.now();
    let error = "";
    try {
      await work(apiKey ? { Authorization: `Bearer ${apiKey}` } : {});
    } catch (reason) {
      error = reason.message || "The request failed";
    }
    setState({ running: false, error, latency: Date.now() - start });
  };

  return { ...state, apiKey, setApiKey, address, setAddress, run };
}

export function TryItCard({ children }) {
  return (
    <Card>
      <h2 className="mb-5 text-base font-semibold">Try it</h2>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </Card>
  );
}

TryItCard.propTypes = { children: PropTypes.node };

export function Field({ label, htmlFor, hint, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

Field.propTypes = { label: PropTypes.string.isRequired, htmlFor: PropTypes.string, hint: PropTypes.string, children: PropTypes.node };

export function TextField({ label, hint, value, onChange, code = false, ...props }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} className={code ? "font-mono" : undefined} {...props} />
    </Field>
  );
}

TextField.propTypes = {
  label: PropTypes.string.isRequired,
  hint: PropTypes.string,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func.isRequired,
  code: PropTypes.bool,
};

/** `options` are strings or { value, label }. */
export function SelectField({ label, value, onChange, options }) {
  return (
    <Select
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={options.map((option) => (typeof option === "string" ? { value: option, label: option || "Provider default" } : option))}
    />
  );
}

SelectField.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.string, onChange: PropTypes.func.isRequired, options: PropTypes.array.isRequired };

export function CheckField({ label, checked, onChange }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-3 text-sm">
      <Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <span>{label}</span>
    </label>
  );
}

CheckField.propTypes = { label: PropTypes.string.isRequired, checked: PropTypes.bool, onChange: PropTypes.func.isRequired };

/** Listed models as a select; a free text field when the provider has none listed. */
export function ModelField({ models, value, onChange, placeholder = "Model ID from the provider" }) {
  if (models.length === 0) return <TextField label="Model" value={value} onChange={onChange} placeholder={placeholder} code />;
  return <SelectField label="Model" value={value} onChange={onChange} options={models.map((model) => ({ value: model.id, label: model.name || model.id }))} />;
}

ModelField.propTypes = { models: PropTypes.array.isRequired, value: PropTypes.string, onChange: PropTypes.func.isRequired, placeholder: PropTypes.string };

function CopyButton({ text, label }) {
  const { copied, copy } = useCopyToClipboard();
  return (
    <Button type="button" variant="ghost" size="sm" onClick={() => copy(text)}>
      {copied ? <Check /> : <Copy />}
      <span>{copied ? "Copied" : label}</span>
    </Button>
  );
}

CopyButton.propTypes = { text: PropTypes.string.isRequired, label: PropTypes.string.isRequired };

export function DownloadLink({ href, filename }) {
  return (
    <Button asChild variant="outline" size="sm">
      <a href={href} download={filename}><Download /> Download</a>
    </Button>
  );
}

DownloadLink.propTypes = { href: PropTypes.string.isRequired, filename: PropTypes.string.isRequired };

const codeBlock = "max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted px-4 py-3 font-mono text-xs text-foreground";

/**
 * The run button and the same request as a command. For the screen,
 * `buildCommand(key, forScreen)` gets a masked key and may shorten the body;
 * only the clipboard receives the real key.
 */
export function RequestSection({ tryIt, onRun, disabled, buildCommand, children }) {
  const { apiKey, setApiKey, address, setAddress, running, error } = tryIt;
  return (
    <>
      <div className="flex flex-col gap-2">
        <Button type="button" disabled={disabled || running} onClick={onRun} className="self-start">
          {running ? <LoaderCircle className="animate-spin" /> : <Play />}
          <span>{running ? "Sending" : "Send request"}</span>
        </Button>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription className="break-words">{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      <details className="group border-t border-border pt-4">
        <summary className="cursor-pointer rounded-sm text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">Request as a command</summary>
        <div className="mt-3 flex min-w-0 flex-col gap-4">
          <pre className={codeBlock}>{buildCommand(apiKey ? maskKey(apiKey) : "YOUR_KEY", true)}</pre>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-muted-foreground">{apiKey ? "The copied command contains your full API key." : "Replace YOUR_KEY with an API key."}</p>
            <CopyButton text={buildCommand(apiKey || "YOUR_KEY", false)} label="Copy command" />
          </div>
          <TextField label="Address" value={address} onChange={setAddress} code />
          <TextField label="API key" type="password" autoComplete="off" value={apiKey} onChange={setApiKey} placeholder="No key yet" code />
          {children}
        </div>
      </details>
    </>
  );
}

RequestSection.propTypes = {
  tryIt: PropTypes.object.isRequired,
  onRun: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  buildCommand: PropTypes.func.isRequired,
  children: PropTypes.node,
};

/** What came back, or a sample of it before the first run. */
export function ResponseSection({ latency, text, copyText, sample, note, children }) {
  const done = Boolean(text || children);
  return (
    <section className="flex min-w-0 flex-col gap-3 border-t border-border pt-4" aria-live="polite">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          <span>{done || note ? "Response" : "Sample response"}</span>
          {done && latency != null ? <span className="ml-2 font-normal text-muted-foreground tabular-nums">{`${latency} ms`}</span> : null}
        </h3>
        {text ? <CopyButton text={copyText || text} label="Copy response" /> : null}
      </div>
      {children}
      {!done && note ? <p className="text-[13px] text-muted-foreground">{note}</p> : null}
      {text || (!done && sample) ? <pre className={codeBlock}>{text || sample}</pre> : null}
    </section>
  );
}

ResponseSection.propTypes = {
  latency: PropTypes.number,
  text: PropTypes.string,
  copyText: PropTypes.string,
  sample: PropTypes.string,
  note: PropTypes.string,
  children: PropTypes.node,
};
