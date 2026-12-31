"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import PropTypes from "prop-types";
import { Check, Copy, Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { ConfirmModal, EmptyState, Modal, PageActions } from "@/shared/components";
import SelectionBar from "@/shared/components/SelectionBar";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Switch } from "@/shared/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatAgo } from "@/shared/components/usageFormat";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import { daysUntil, fetchJson, formatDate, formatDateTime, maskKey } from "../components/format";
import { KeyLimitMeter, KeyStateBadge, keyState } from "../endpoint/components/KeyLimitStatus";
import KeyEditorDialog from "./KeyEditorDialog";

const SEARCH_FROM = 8;
const NAMED_IN_CONFIRM = 6;
const JSON_HEADERS = { "Content-Type": "application/json" };

const isOn = (key) => key.isActive !== false;
const callsHref = (key) => `/dashboard/logs?period=30d&keyId=${encodeURIComponent(key.id)}`;

/** Table cell that becomes a labelled line when the row stacks on small screens. */
function Cell({ label, className, children }) {
  return (
    <TableCell className={cn("@max-[58rem]:block @max-[58rem]:whitespace-normal @max-[58rem]:p-0!", className)}>
      {label ? <span className="mb-1 block text-xs text-muted-foreground @min-[58rem]:hidden">{label}</span> : null}
      {children}
    </TableCell>
  );
}
Cell.propTypes = { label: PropTypes.string, className: PropTypes.string, children: PropTypes.node };

function KeyExpiry({ apiKey }) {
  if (!apiKey.expiresAt) return <span className="text-muted-foreground">No expiry</span>;
  const days = daysUntil(apiKey.expiresAt);
  return (
    <span title={formatDateTime(apiKey.expiresAt)}>
      <span className="block">{formatDate(apiKey.expiresAt)}</span>
      {days > 0 && days <= 30 ? (
        <span className="block text-sm text-muted-foreground">
          {days === 1 ? "Less than a day left" : <>{days} <span>days left</span></>}
        </span>
      ) : null}
    </span>
  );
}
KeyExpiry.propTypes = { apiKey: PropTypes.object.isRequired };

function KeyModels({ access }) {
  if (!access?.restricted) return <span className="text-muted-foreground">All models</span>;
  const { allow } = access;
  if (!allow.length) return <span>None</span>;
  if (allow.length === 1) return <span className="block truncate @min-[58rem]:max-w-36" title={allow[0]}>{allow[0]}</span>;
  return <span title={allow.join("\n")}>{allow.length} <span>models</span></span>;
}
KeyModels.propTypes = { access: PropTypes.object };

/** When the key last answered a call, linked to those calls. */
function LastUsed({ apiKey, lastUsed, prefix = false, className }) {
  const at = lastUsed?.[apiKey.id];
  if (!at) return <span className={cn("text-muted-foreground", className)}>{lastUsed === null ? "—" : "Never"}</span>;
  return (
    <Link
      href={callsHref(apiKey)}
      title={`${formatDateTime(at)}. See its calls`}
      className={cn("touch-target rounded-sm text-muted-foreground underline decoration-input underline-offset-4 outline-none hover:text-foreground hover:decoration-current focus-visible:ring-[3px] focus-visible:ring-ring/60", className)}
    >
      {prefix ? <><span>Last used</span> </> : null}<span>{formatAgo(at)}</span>
    </Link>
  );
}
LastUsed.propTypes = { apiKey: PropTypes.object.isRequired, lastUsed: PropTypes.object, prefix: PropTypes.bool, className: PropTypes.string };

/** What a confirmation is about to touch: each key by name, and whether an app still uses it. */
function KeyList({ keys, lastUsed }) {
  const extra = keys.length - NAMED_IN_CONFIRM;
  return (
    <span className="mb-3 block divide-y rounded-md border bg-muted px-3 text-foreground">
      {keys.slice(0, NAMED_IN_CONFIRM).map((key) => (
        <span key={key.id} className="flex items-baseline justify-between gap-4 py-2">
          <strong className="min-w-0 truncate font-semibold" data-i18n-skip="true">{key.name}</strong>
          {lastUsed ? (
            <span className="shrink-0 text-muted-foreground">
              {lastUsed[key.id] ? <><span>Last used</span> <span>{formatAgo(lastUsed[key.id])}</span></> : "Never used"}
            </span>
          ) : null}
        </span>
      ))}
      {extra > 0 ? <span className="block py-2 text-muted-foreground">{`and ${extra} more`}</span> : null}
    </span>
  );
}
KeyList.propTypes = { keys: PropTypes.array.isRequired, lastUsed: PropTypes.object };

const CONFIRM_TEXT = {
  delete: {
    title: ["Delete this key?", "Delete these keys?"],
    button: ["Delete key", "Delete keys"],
    body: ["Apps using it are refused right away. This cannot be undone.", "Apps using them are refused right away. This cannot be undone."],
  },
  pause: {
    title: ["Pause this key?", "Pause these keys?"],
    button: ["Pause key", "Pause keys"],
    body: ["Apps using it are refused right away, until you turn it back on.", "Apps using them are refused right away, until you turn them back on."],
  },
};

export default function ApiKeysPageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const wantsNew = useSearchParams()?.get("new") === "1";
  const [keys, setKeys] = useState([]);
  const [lastUsed, setLastUsed] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [linkDismissed, setLinkDismissed] = useState(false);
  const [editing, setEditing] = useState(null);
  const [created, setCreated] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState(new Set());
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const selectAllId = useId();
  const listRef = useRef(null);
  const { copied, copy } = useCopyToClipboard();

  const loadKeys = useCallback(async (signal) => {
    const [keysResult, usageResult] = await Promise.allSettled([
      fetchJson("/api/keys", { signal }),
      fetchJson("/api/usage/keys?period=all", { signal }),
    ]);
    if (signal?.aborted) return;
    if (keysResult.status === "fulfilled") {
      setKeys(Array.isArray(keysResult.value.keys) ? keysResult.value.keys : []);
      setLoadError("");
    } else {
      setLoadError(keysResult.reason.message);
    }
    // `null` means unknown, which must not read as "never used".
    setLastUsed(
      usageResult.status === "fulfilled"
        ? Object.fromEntries((usageResult.value.keys || []).map((row) => [row.keyId, row.lastUsed]))
        : null,
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadKeys(controller.signal));
    return () => controller.abort();
  }, [loadKeys]);

  // Dropping `?new=1` from the address takes a moment, so close the dialog first
  // and forget that once the address has caught up.
  if (linkDismissed && !wantsNew) setLinkDismissed(false);
  const closeCreate = () => {
    setCreating(false);
    if (!wantsNew) return;
    setLinkDismissed(true);
    router.replace(pathname);
  };

  const toggleKeyVisibility = (keyId) => {
    setVisibleKeys((current) => {
      const next = new Set(current);
      if (!next.delete(keyId)) next.add(keyId);
      return next;
    });
  };

  /**
   * One change on one or many keys. Whatever fails stays selected, so the same
   * button tries again on exactly those.
   */
  const apply = async (action, targets) => {
    setBulkBusy(true);
    const done = new Set();
    let failure = "";
    for (const key of targets) {
      try {
        await fetchJson(`/api/keys/${key.id}`, action === "delete"
          ? { method: "DELETE" }
          : { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ isActive: action === "on" }) });
        done.add(key.id);
      } catch (error) {
        failure = error.message;
      }
    }
    setKeys((current) => (action === "delete"
      ? current.filter((row) => !done.has(row.id))
      : current.map((row) => (done.has(row.id) ? { ...row, isActive: action === "on" } : row))));
    setSelectedIds((current) => new Set([...current].filter((id) => !done.has(id))));
    setBulkBusy(false);

    const failed = targets.length - done.size;
    if (failed > 0) {
      notify.error(targets.length === 1
        ? failure || "The key was not changed. Try again."
        : `${failed} of ${targets.length} keys were not changed. Try again.`);
    } else if (targets.length === 1) {
      notify.success({ on: "Key is on", pause: "Key is paused", delete: "Key deleted" }[action]);
    } else {
      notify.success(`${done.size} ${{ on: "keys are on", pause: "keys are paused", delete: "keys deleted" }[action]}`);
    }
  };

  const confirm = async () => {
    setConfirmBusy(true);
    await apply(confirmState.action, confirmState.keys);
    setConfirmBusy(false);
    setConfirmState(null);
  };

  const needle = query.trim().toLowerCase();
  const visible = keys.filter((key) => !needle || `${key.name} ${key.note || ""}`.toLowerCase().includes(needle));
  // Only rows in view count, so an action never reaches one the search has hidden.
  const selected = visible.filter((key) => selectedIds.has(key.id));
  const selectable = keys.length > 1;
  const allSelected = visible.length > 0 && selected.length === visible.length;
  const toggleSelected = (keyId) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(keyId)) next.add(keyId);
      return next;
    });
  };
  const confirmText = confirmState ? CONFIRM_TEXT[confirmState.action] : null;
  const wording = confirmState?.keys.length > 1 ? 1 : 0;

  return (
    <>
      <PageActions>
        <Button onClick={() => setCreating(true)}>
          <Plus />
          Create key
        </Button>
      </PageActions>

      {loadError ? (
        <Alert variant="destructive" className="mb-6">
          <AlertTitle>Your keys did not load</AlertTitle>
          <AlertDescription>
            <p>{loadError}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => loadKeys()}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <div className="grid gap-3 rounded-lg border bg-card p-5 sm:p-6" role="status" aria-label="Loading keys">
          {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-14" />)}
        </div>
      ) : keys.length === 0 ? (
        loadError ? null : (
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon="key"
              title="No keys yet"
              description="Every call needs a key. Give each app its own, so you can limit or remove one without touching the rest."
              action={<Button variant="outline" onClick={() => setCreating(true)}>Create key</Button>}
            />
          </div>
        )
      ) : (
        <div className="flex min-w-0 flex-col gap-4">
          <div ref={listRef} className="overflow-clip rounded-lg border bg-card">
            {selectable ? (
              <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2 max-sm:px-5">
                <label htmlFor={selectAllId} className="flex min-h-9 items-center gap-3 pr-2 text-sm">
                  <Checkbox
                    data-select-all
                    id={selectAllId}
                    checked={allSelected ? true : selected.length ? "indeterminate" : false}
                    onCheckedChange={() => setSelectedIds(allSelected ? new Set() : new Set(visible.map((key) => key.id)))}
                    disabled={bulkBusy || visible.length === 0}
                    aria-label="Select all shown"
                  />
                  <span className="text-muted-foreground">Select all</span>
                </label>
                {keys.length > SEARCH_FROM ? (
                  <label className="relative block w-full sm:ml-auto sm:w-72">
                    <span className="sr-only">Search keys</span>
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or note" className="pl-9" />
                  </label>
                ) : null}
              </div>
            ) : null}
            {visible.length === 0 ? (
              <EmptyState compact title="No key matches" action={<Button variant="outline" size="sm" onClick={() => setQuery("")}>Clear search</Button>} />
            ) : (
              <Table className="@max-[58rem]:block">
                <TableHeader className="@max-[58rem]:hidden">
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead>Limit used</TableHead>
                    <TableHead>Models</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="@max-[69rem]:hidden">Last used</TableHead>
                    <TableHead>On</TableHead>
                    <TableHead><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="@max-[58rem]:block">
                  {visible.map((key) => {
                    const isActive = isOn(key);
                    const isSelected = selectable && selectedIds.has(key.id);
                    const isVisible = visibleKeys.has(key.id);
                    const state = keyState(key);
                    return (
                      <TableRow
                        key={key.id}
                        data-state={isSelected ? "selected" : undefined}
                        className="@max-[58rem]:grid @max-[58rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @max-[58rem]:gap-x-4 @max-[58rem]:gap-y-4 @max-[58rem]:p-5"
                      >
                        <Cell className="@max-[58rem]:col-span-2 @min-[58rem]:w-full @min-[58rem]:min-w-28 @min-[58rem]:max-w-0">
                          <span className="flex min-w-0 items-start gap-3">
                            {selectable ? (
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleSelected(key.id)}
                                disabled={bulkBusy}
                                aria-label={`Select ${key.name}`}
                                className="mt-0.5"
                              />
                            ) : null}
                            <span className="min-w-0 flex-1">
                              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                <span className={cn("min-w-0 truncate font-semibold", !isActive && "text-muted-foreground")} title={key.name}>{key.name}</span>
                                {state.id === "active" ? null : <KeyStateBadge state={state} />}
                              </span>
                              {key.note ? (
                                <span className="mt-0.5 block truncate text-sm text-muted-foreground" title={key.note}>{key.note}</span>
                              ) : null}
                              {/* The Last used column is hidden at these widths. */}
                              {lastUsed?.[key.id] ? (
                                <span className="mt-0.5 hidden truncate text-sm @min-[58rem]:@max-[69rem]:block">
                                  <LastUsed apiKey={key} lastUsed={lastUsed} prefix />
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </Cell>
                        <Cell className="@max-[58rem]:col-span-3 @max-[58rem]:row-start-2">
                          <span className="flex min-w-0 items-center">
                            <code
                              className={cn("min-w-0 font-mono text-sm", isVisible ? "break-all whitespace-normal @min-[58rem]:w-52" : "truncate text-muted-foreground")}
                              data-i18n-skip="true"
                            >
                              {isVisible ? key.key : maskKey(key.key)}
                            </code>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="ml-1.5 text-muted-foreground"
                              onClick={() => toggleKeyVisibility(key.id)}
                              aria-pressed={isVisible}
                              aria-label={`Show ${key.name}`}
                              title={isVisible ? "Hide key" : "Show key"}
                            >
                              {isVisible ? <EyeOff /> : <Eye />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground"
                              onClick={() => copy(key.key, key.id)}
                              aria-label={`Copy ${key.name}`}
                              title="Copy key"
                            >
                              {copied === key.id ? <Check className="text-success" /> : <Copy />}
                            </Button>
                          </span>
                        </Cell>
                        <Cell label="Limit used" className="@max-[58rem]:col-span-3">
                          {key.limitStatus?.limit ? (
                            <KeyLimitMeter status={key.limitStatus} className="@min-[58rem]:w-44" />
                          ) : (
                            <span className="text-muted-foreground">No limit</span>
                          )}
                        </Cell>
                        <Cell label="Models"><KeyModels access={key.access} /></Cell>
                        <Cell label="Expires"><KeyExpiry apiKey={key} /></Cell>
                        <Cell label="Last used" className="@max-[58rem]:min-w-16 @min-[58rem]:@max-[69rem]:hidden">
                          <LastUsed apiKey={key} lastUsed={lastUsed} />
                        </Cell>
                        <Cell className="@max-[58rem]:col-start-3 @max-[58rem]:row-start-1 @max-[58rem]:justify-self-end">
                          <Switch
                            checked={isActive}
                            onCheckedChange={(next) => (next ? apply("on", [key]) : setConfirmState({ action: "pause", keys: [key] }))}
                            aria-label={`${key.name} is on`}
                            title={isActive ? "Pause key" : "Turn key on"}
                          />
                        </Cell>
                        <Cell className="@max-[58rem]:col-span-3">
                          <span className="flex items-center gap-1 @max-[58rem]:gap-2 @min-[58rem]:justify-end">
                            <Button variant="outline" size="sm" onClick={() => setEditing(key)} aria-label={`Edit ${key.name}`}>
                              <Pencil />
                              <span className="@min-[58rem]:@max-[69rem]:hidden">Edit</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => setConfirmState({ action: "delete", keys: [key] })}
                              aria-label={`Delete ${key.name}`}
                              title="Delete key"
                            >
                              <Trash2 />
                            </Button>
                          </span>
                        </Cell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
          {selected.length > 0 ? (
            <SelectionBar count={selected.length} label="Selected keys" listRef={listRef} onClear={() => setSelectedIds(new Set())}>
              {selected.every(isOn) ? null : <Button variant="outline" disabled={bulkBusy} onClick={() => apply("on", selected.filter((key) => !isOn(key)))}>Turn on</Button>}
              {selected.some(isOn) ? <Button variant="outline" disabled={bulkBusy} onClick={() => setConfirmState({ action: "pause", keys: selected.filter(isOn) })}>Pause</Button> : null}
              <Button variant="outline" className="text-destructive" disabled={bulkBusy} onClick={() => setConfirmState({ action: "delete", keys: selected })}>Delete</Button>
            </SelectionBar>
          ) : null}
        </div>
      )}

      {creating || (wantsNew && !linkDismissed) ? (
        <KeyEditorDialog
          onClose={closeCreate}
          onCreated={async (result) => {
            await loadKeys();
            closeCreate();
            setCreated(result);
          }}
        />
      ) : null}

      {editing ? (
        <KeyEditorDialog
          key={editing.id}
          apiKey={editing}
          onClose={() => setEditing(null)}
          onSaved={async (changed) => {
            if (changed) {
              await loadKeys();
              notify.success("Key saved");
            }
            setEditing(null);
          }}
        />
      ) : null}

      <Modal
        isOpen={!!created}
        title="API Key Created"
        size="lg"
        closeOnOverlay={false}
        onClose={() => setCreated(null)}
        footer={<Button onClick={() => setCreated(null)}>Done</Button>}
      >
        <div className="flex flex-col gap-4">
          {created?.incomplete ? (
            <Alert variant="warning">
              <AlertTitle>Note and model access were not saved</AlertTitle>
              <AlertDescription>This key can call every model for now. Edit it before you share it.</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-3 rounded-lg bg-muted p-4 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 select-all break-all font-mono text-sm" data-i18n-skip="true">{created?.key}</code>
            <Button variant="outline" onClick={() => copy(created.key, "created")}>
              {copied === "created" ? <Check /> : <Copy />}
              {copied === "created" ? "Copied" : "Copy key"}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">Store this key securely. You can view or copy it later from the API Keys list.</p>
        </div>
      </Modal>

      {confirmState ? (
        <ConfirmModal
          isOpen
          onClose={() => !confirmBusy && setConfirmState(null)}
          onConfirm={confirm}
          loading={confirmBusy}
          variant={confirmState.action === "delete" ? "danger" : "primary"}
          title={confirmText.title[wording]}
          confirmText={confirmText.button[wording]}
          message={
            <>
              <KeyList keys={confirmState.keys} lastUsed={lastUsed} />
              <span>{confirmText.body[wording]}</span>
            </>
          }
        />
      ) : null}
    </>
  );
}
