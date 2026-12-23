"use client";

import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronRight, ExternalLink, Info, Loader2, Plus, TriangleAlert, X } from "lucide-react";

import { Badge, Skeleton, TerminalBlock, Toggle } from "@/shared/components";
import { ConfigFiles } from "@/shared/components/ManualConfigModal";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Icon } from "@/shared/components/ui/icon";
import { Input } from "@/shared/components/ui/input";
import { cn } from "@/shared/utils/cn";

/**
 * The one layout behind every CLI tool page: where the tool points now, the
 * settings to change on the left, and the file those settings produce on the
 * right. Each `*ToolCard` keeps its own state and API calls and fills this in.
 */

export const TOOL_STATES = {
  configured: { label: "Connected", variant: "success" },
  not_configured: { label: "Not set up", variant: "default" },
  other: { label: "Points elsewhere", variant: "info" },
  missing: { label: "Not installed", variant: "default" },
  guide: { label: "Manual setup", variant: "default" },
  unknown: { label: "Unknown", variant: "default" },
};

export function ToolStateBadge({ state }) {
  const { label, variant } = TOOL_STATES[state] || TOOL_STATES.unknown;
  return <Badge variant={variant} dot>{label}</Badge>;
}

export function ToolIcon({ tool, className }) {
  const [failed, setFailed] = useState(false);
  if (tool.image && !failed) {
    return (
      <Image
        src={tool.image}
        alt=""
        width={32}
        height={32}
        sizes="32px"
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn("size-8 shrink-0 rounded-sm object-contain", className)}
      />
    );
  }
  return <Icon name={tool.icon || "terminal"} className={cn("size-6 shrink-0 text-muted-foreground", className)} />;
}

const NOTE_VARIANTS = { warning: "warning", error: "destructive", cloudCheck: "destructive" };

export function ToolNotes({ notes = [] }) {
  if (!notes.length) return null;
  return (
    <div className="grid gap-2">
      {notes.map((note) => {
        // The catalogue marks plain file locations as warnings; they are only information.
        const variant = /^Config path/.test(note.text) ? undefined : NOTE_VARIANTS[note.type];
        return (
          <Alert key={note.text} variant={variant} role="note">
            {variant ? <TriangleAlert aria-hidden /> : <Info aria-hidden />}
            <AlertDescription className="text-foreground">{note.text}</AlertDescription>
          </Alert>
        );
      })}
    </div>
  );
}

/** A settings row: name and explanation left, control right; stacked on phones. */
export function Field({ label, hint, htmlFor, error, children, className }) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div className={cn("grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-start", className)}>
      <div className="min-w-0 sm:pt-2">
        <Label htmlFor={htmlFor} className="block break-words text-sm font-semibold">{label}</Label>
        {hint ? <p className="mt-1 text-[13px] text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="min-w-0">
        {children}
        {error ? <p role="alert" className="mt-1.5 text-[13px] text-destructive">{error}</p> : null}
      </div>
    </div>
  );
}

/** Text box for a model id plus the picker. Any id can be typed by hand. */
export function ModelInput({ id, value = "", onChange, onPick, canPick, placeholder = "provider/model-id", label, onEnter, invalid }) {
  return (
    <div className="flex min-w-0 gap-2">
      <div className="relative min-w-0 flex-1">
        <Input
          id={id}
          value={value}
          aria-label={id ? undefined : label}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onEnter ? (event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            onEnter();
          } : undefined}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className="pr-9 font-mono text-[13px] md:text-[13px]"
        />
        {value ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onChange("")}
            aria-label={`Clear ${label || "model"}`}
            className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground active:-translate-y-1/2"
          >
            <X aria-hidden />
          </Button>
        ) : null}
      </div>
      <Button type="button" variant="outline" onClick={onPick} disabled={!canPick}>Browse</Button>
    </div>
  );
}

export function ModelField({ label, hint, error, ...input }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id} error={error}>
      <ModelInput id={id} label={label} invalid={Boolean(error)} {...input} />
    </Field>
  );
}

/** A removable list of ids. `renderExtra(id)` adds per-row controls. */
export function ModelList({ models, onRemove, empty, renderExtra }) {
  if (!models.length) return <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {models.map((model) => (
        <li key={model} className="py-1.5 pl-3 pr-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-[13px]" data-i18n-skip="true">{model}</span>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => onRemove(model)} aria-label={`Remove ${model}`}>
              <X aria-hidden />
            </Button>
          </div>
          {renderExtra?.(model)}
        </li>
      ))}
    </ul>
  );
}

export function AddButton({ children, ...props }) {
  return (
    <Button type="button" variant="outline" size="sm" {...props}>
      <Plus aria-hidden />
      <span>{children}</span>
    </Button>
  );
}

/** An on/off row. The explanation is always visible, never in a tooltip. */
export function SwitchField({ label, hint, checked, onChange, disabled }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
        {hint ? <p className="mt-1 max-w-[60ch] text-[13px] text-muted-foreground">{hint}</p> : null}
      </div>
      <Toggle id={id} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

/** Rarely needed settings, folded away. */
export function MoreSettings({ label, hint, children }) {
  return (
    <details className="group py-4">
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
        <span>{label}</span>
      </summary>
      {hint ? <p className="mt-1 pl-6 text-[13px] text-muted-foreground">{hint}</p> : null}
      <div className="mt-2 divide-y">{children}</div>
    </details>
  );
}

function InstallHelp({ tool, install = {}, error }) {
  const docsUrl = install.docsUrl || tool.docsUrl;
  return (
    <div className="grid gap-4 rounded-xl border bg-card p-5 sm:p-6">
      <div>
        <h2 className="text-base font-semibold">{install.title || <><span data-i18n-skip="true">{tool.name}</span> <span>was not found on this server</span></>}</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
          {install.text || "Install it here to let Router2k write its settings. If the tool runs on another machine, choose the settings below and copy the file over."}
        </p>
        {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      </div>
      {install.command ? <TerminalBlock command={install.command} /> : null}
      {install.verify ? (
        <p className="text-sm text-muted-foreground">
          <span>Then check it with</span> <code className="rounded-xs bg-muted px-1.5 py-0.5 font-mono text-[13px] text-foreground">{install.verify}</code>
        </p>
      ) : null}
      {docsUrl ? (
        <a
          href={docsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
        >
          <span>Installation guide</span>
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      ) : null}
    </div>
  );
}

export function ToolSkeleton() {
  return (
    <div className="grid gap-6" role="status" aria-label="Loading">
      <Skeleton className="h-16 rounded-xl" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

/** The key every config file is written with, mirroring what Apply sends. */
export function previewKey(selectedApiKey, cloudEnabled) {
  return selectedApiKey?.trim() || (!cloudEnabled ? "sk_9router" : "<API_KEY_FROM_DASHBOARD>");
}

export default function ToolLayout({
  tool,
  checking = false,
  ready = true,
  installed,
  state,
  currentUrl,
  currentExtra,
  install,
  statusError,
  notes,
  message,
  onApply,
  applyLabel = "Apply",
  applyDisabled = false,
  applyHint,
  applying = false,
  onReset,
  resetDisabled = false,
  resetting = false,
  extraActions,
  configs = [],
  secret,
  before,
  after,
  children,
}) {
  if (!ready) return <ToolSkeleton />;

  return (
    <div className="grid min-w-0 gap-6">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-5 py-4 sm:px-6">
        <ToolIcon tool={tool} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold" data-i18n-skip="true">{tool.name}</p>
          {currentUrl ? (
            <p className="break-all text-[13px] text-muted-foreground">
              <span>Now using</span> <span className="font-mono" data-i18n-skip="true">{currentUrl}</span>
              {currentExtra ? <span data-i18n-skip="true"> · {currentExtra}</span> : null}
            </p>
          ) : (
            <p className="text-[13px] text-muted-foreground">{tool.description}</p>
          )}
        </div>
        {checking ? (
          <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground" role="status">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            <span>Checking</span>
          </span>
        ) : (
          <ToolStateBadge state={installed ? state : "missing"} />
        )}
      </div>

      {installed ? null : <InstallHelp tool={tool} install={install} error={statusError} />}
      <ToolNotes notes={notes} />
      {before}

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <section className="min-w-0 rounded-xl border bg-card" aria-label="Settings">
          <div className="divide-y px-5 py-1 sm:px-6">{children}</div>
          {message ? (
            <div className="px-5 pb-4 sm:px-6">
              <Alert variant={message.type === "success" ? "success" : "destructive"} role={message.type === "success" ? "status" : "alert"}>
                <AlertTitle className="line-clamp-none">{message.text}</AlertTitle>
              </Alert>
            </div>
          ) : null}
          {installed ? (
            <div className="flex flex-wrap items-center gap-2 border-t px-5 py-4 sm:px-6">
              <Button type="button" onClick={onApply} disabled={applyDisabled || applying}>
                {applying ? <Loader2 aria-hidden className="animate-spin" /> : null}
                <span>{applyLabel}</span>
              </Button>
              {extraActions}
              <Button type="button" variant="outline" onClick={onReset} disabled={resetDisabled || resetting}>
                {resetting ? <Loader2 aria-hidden className="animate-spin" /> : null}
                <span>Reset</span>
              </Button>
              <p className="basis-full text-[13px] text-muted-foreground">
                {applyDisabled && applyHint ? applyHint : "Apply writes the file on this server. Reset removes what Router2k added to it."}
              </p>
            </div>
          ) : null}
        </section>

        <section className="min-w-0 rounded-xl border bg-card p-5 sm:p-6" aria-labelledby="tool-config-title">
          <h2 id="tool-config-title" className="text-base font-semibold">Config file</h2>
          <p className="mb-4 mt-1 text-[13px] text-muted-foreground">What these settings produce. Copy it to set up another machine by hand.</p>
          <ConfigFiles configs={configs} secret={secret} />
        </section>
      </div>
      {after}
    </div>
  );
}

export function EmptyKeysHint({ href }) {
  return (
    <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
      <span>You have no API key yet, and requests are refused without one.</span>{" "}
      <Link href={href} className="font-semibold text-foreground underline underline-offset-4">Create a key</Link>
    </p>
  );
}
