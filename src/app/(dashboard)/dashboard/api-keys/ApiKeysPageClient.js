"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import PropTypes from "prop-types";
import { Check, Copy, Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { ConfirmModal, EmptyState, Modal, PageActions } from "@/shared/components";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Switch } from "@/shared/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import { daysUntil, fetchJson, formatAge, formatDate, formatDateTime, maskKey } from "../components/format";
import { KeyLimitMeter, KeyStateBadge, keyState } from "../endpoint/components/KeyLimitStatus";
import KeyEditorDialog from "./KeyEditorDialog";

const SEARCH_FROM = 8;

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

  const setActive = async (key, isActive) => {
    try {
      await fetchJson(`/api/keys/${key.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      setKeys((current) => current.map((row) => (row.id === key.id ? { ...row, isActive } : row)));
      notify.success(isActive ? "Key is on" : "Key is paused");
    } catch (error) {
      notify.error(error.message || "The key was not changed. Try again.");
    }
  };

  const remove = async (key) => {
    try {
      await fetchJson(`/api/keys/${key.id}`, { method: "DELETE" });
      setKeys((current) => current.filter((row) => row.id !== key.id));
      notify.success("Key deleted");
    } catch (error) {
      notify.error(error.message || "The key was not deleted. Try again.");
    }
  };

  const confirm = async () => {
    setConfirmBusy(true);
    await (confirmState.action === "delete" ? remove(confirmState.key) : setActive(confirmState.key, false));
    setConfirmBusy(false);
    setConfirmState(null);
  };

  const needle = query.trim().toLowerCase();
  const visible = keys.filter((key) => !needle || `${key.name} ${key.note || ""}`.toLowerCase().includes(needle));
  const deleting = confirmState?.action === "delete";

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
        <div className="overflow-hidden rounded-lg border bg-card">
          {keys.length > SEARCH_FROM ? (
            <div className="border-b p-4 sm:px-6">
              <label className="relative block sm:w-80">
                <span className="sr-only">Search keys</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or note" className="pl-9" />
              </label>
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
                  const isActive = key.isActive !== false;
                  const isVisible = visibleKeys.has(key.id);
                  const state = keyState(key);
                  return (
                    <TableRow
                      key={key.id}
                      className="@max-[58rem]:grid @max-[58rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @max-[58rem]:gap-x-4 @max-[58rem]:gap-y-4 @max-[58rem]:p-5"
                    >
                      <Cell className="@max-[58rem]:col-span-2 @min-[58rem]:w-full @min-[58rem]:min-w-28 @min-[58rem]:max-w-0">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={cn("min-w-0 truncate font-semibold", !isActive && "text-muted-foreground")} title={key.name}>{key.name}</span>
                          {state.id === "active" ? null : <KeyStateBadge state={state} />}
                        </span>
                        {key.note ? (
                          <span className="mt-0.5 block truncate text-sm text-muted-foreground" title={key.note}>{key.note}</span>
                        ) : null}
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
                        <span className="text-muted-foreground" title={lastUsed?.[key.id] ? formatDateTime(lastUsed[key.id]) : undefined}>
                          {lastUsed === null ? "—" : lastUsed[key.id] ? formatAge(lastUsed[key.id]) : "Never"}
                        </span>
                      </Cell>
                      <Cell className="@max-[58rem]:col-start-3 @max-[58rem]:row-start-1 @max-[58rem]:justify-self-end">
                        <Switch
                          checked={isActive}
                          onCheckedChange={(next) => (next ? setActive(key, true) : setConfirmState({ action: "pause", key }))}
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
                            onClick={() => setConfirmState({ action: "delete", key })}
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

      <ConfirmModal
        isOpen={!!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={confirm}
        loading={confirmBusy}
        variant={deleting ? "danger" : "primary"}
        title={deleting ? "Delete this key?" : "Pause this key?"}
        confirmText={deleting ? "Delete key" : "Pause key"}
        message={
          <>
            <strong className="font-semibold text-foreground">{confirmState?.key.name}</strong>
            {": "}
            <span>
              {deleting
                ? "apps using it are refused right away. This cannot be undone."
                : "apps using it are refused right away, until you turn it back on."}
            </span>
          </>
        }
      />
    </>
  );
}
