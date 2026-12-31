"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Activity, ChevronDown, Ellipsis, Pencil, Plus, Rocket, Search, Trash2, Upload } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import { ConfirmModal } from "@/shared/components/Modal";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { PageActions } from "@/shared/components/shell/PageTitle";
import Toggle from "@/shared/components/Toggle";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { filterProxyPools, getVisibleProxyPoolSelection, updateProxyPoolSelection } from "@/shared/utils/proxyPoolSelection";
import { notify } from "@/store/notificationStore";

import PoolAccountsDialog from "./PoolAccountsDialog";
import { DeployRelayDialog, ImportDialog, PoolFormDialog } from "./PoolDialogs";
import { maskProxyUrl } from "./proxyUrl";
import { RELAYS, poolKind } from "./relays";
import { useProxyPools } from "./useProxyPools";

function formatTested(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function Health({ pool, testing }) {
  const tested = formatTested(pool.lastTestedAt);
  const state = testing
    ? { dot: "bg-muted-foreground animate-pulse", label: "Testing" }
    : pool.testStatus === "active"
      ? { dot: "bg-success", label: "Working" }
      : pool.testStatus === "error"
        ? { dot: "bg-destructive", label: "Failed" }
        : { dot: "bg-input", label: "Not tested" };
  const reason = !testing && pool.testStatus === "error" ? maskProxyUrl(pool.lastError) : "";
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-2 font-medium">
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", state.dot)} />
        <span>{state.label}</span>
        {tested && !testing ? <span className="font-normal text-muted-foreground">{tested}</span> : null}
      </p>
      {reason ? <p className="mt-0.5 line-clamp-2 whitespace-normal text-sm text-muted-foreground [overflow-wrap:anywhere]" title={reason}>{reason}</p> : null}
    </div>
  );
}

function PoolRow({ pool, selected, locked, testing, onSelect, onToggle, onTest, onEdit, onDelete, onShowAccounts }) {
  const bound = pool.boundConnectionCount || 0;
  const address = maskProxyUrl(pool.proxyUrl);
  // The count opens the accounts behind it.
  const boundCount = bound > 0 ? (
    <button
      type="button"
      onClick={onShowAccounts}
      aria-label={`Show accounts using ${pool.name}`}
      className="touch-target rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
    >
      {bound}
    </button>
  ) : <span>0</span>;
  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell className="w-10 align-top">
        <Checkbox
          className="mt-0.5"
          checked={selected}
          disabled={locked}
          onClick={(event) => onSelect(!selected, event.shiftKey)}
          aria-label={`Select ${pool.name}`}
        />
      </TableCell>
      <TableCell className="w-full max-w-0 align-top">
        <p className="truncate font-semibold" title={pool.name} data-i18n-skip>{pool.name}</p>
        <p className="truncate font-mono text-sm text-muted-foreground" title={address}>{address}</p>
        {pool.noProxy ? (
          <p className="truncate text-sm text-muted-foreground" title={pool.noProxy}>
            <span>Skips</span> <span className="font-mono">{pool.noProxy}</span>
          </p>
        ) : null}
        {pool.strictProxy ? <p className="text-sm text-muted-foreground">Never connects directly</p> : null}
        <p className="text-sm text-muted-foreground md:hidden"><span>Accounts:</span> {boundCount}</p>
        <div className="mt-2 text-sm lg:hidden"><Health pool={pool} testing={testing} /></div>
      </TableCell>
      <TableCell className="align-top max-md:hidden">{poolKind(pool.type)}</TableCell>
      <TableCell className="min-w-56 max-w-72 align-top max-lg:hidden"><Health pool={pool} testing={testing} /></TableCell>
      <TableCell numeric className="align-top max-md:hidden">{boundCount}</TableCell>
      <TableCell className="py-1.5 align-top">
        <div className="flex h-9 items-center justify-end gap-1">
          <Toggle size="sm" checked={pool.isActive === true} onChange={onToggle} disabled={locked || testing} ariaLabel={`Use ${pool.name}`} title={pool.isActive ? "Turn off" : "Turn on"} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" disabled={locked} aria-label={`Actions for ${pool.name}`} title="Actions"><Ellipsis aria-hidden /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={onTest} disabled={testing}><Activity aria-hidden className="size-4" /><span>Test now</span></DropdownMenuItem>
              <DropdownMenuItem onSelect={onEdit}><Pencil aria-hidden className="size-4" /><span>Edit</span></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 aria-hidden className="size-4" /><span>Delete</span></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  );
}

/** Outbound addresses that accounts can be sent through, and whether each one works. */
export default function ProxyPoolsPage() {
  const shellPath = useShellPath();
  const store = useProxyPools();
  const { pools } = store;
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState([]);
  const [dialog, setDialog] = useState(null); // { kind, pool | pools | relay }
  const anchorRef = useRef(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const byStatus = filterProxyPools(pools, status);
    if (!needle) return byStatus;
    return byStatus.filter((pool) => `${pool.name} ${maskProxyUrl(pool.proxyUrl)} ${poolKind(pool.type)}`.toLowerCase().includes(needle));
  }, [pools, status, query]);
  const selectedIds = getVisibleProxyPoolSelection(visible, selection);
  const allSelected = visible.length > 0 && selectedIds.length === visible.length;
  const locked = store.busy || Boolean(store.progress);
  const inUse = pools.filter((pool) => pool.isActive === true).length;

  const clearSelection = () => {
    setSelection([]);
    anchorRef.current = null;
  };
  const select = (id, checked, shiftKey) => {
    const anchorId = anchorRef.current;
    setSelection((prev) => updateProxyPoolSelection(visible, prev, { id, checked, shiftKey, anchorId }));
    anchorRef.current = id;
  };
  const testSelected = () => store.test(selectedIds.length ? visible.filter((pool) => selectedIds.includes(pool.id)) : visible);

  const askDelete = (targets) => {
    const free = targets.filter((pool) => !pool.boundConnectionCount);
    if (free.length === 0 && targets.length === 1) {
      setDialog({ kind: "accounts", pool: targets[0] });
      return;
    }
    if (free.length === 0) {
      notify.warning("Accounts still use this. Move them to another pool in their settings, then delete it.", "In use by accounts");
      return;
    }
    setDialog({ kind: "delete", pools: free, kept: targets.length - free.length });
  };

  const close = () => setDialog(null);
  const add = () => setDialog({ kind: "form", pool: null });

  return (
    <div className="flex flex-col gap-6">
      <PageActions>
        <Button variant="ghost" onClick={() => setDialog({ kind: "import" })}><Upload aria-hidden /><span>Import list</span></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline"><Rocket aria-hidden /><span>Deploy relay</span><ChevronDown aria-hidden /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {RELAYS.map((relay) => (
              <DropdownMenuItem key={relay.id} onSelect={() => setDialog({ kind: "relay", relay })}>{relay.name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button onClick={add}><Plus aria-hidden /><span>Add pool</span></Button>
      </PageActions>

      {pools.length > 0 ? (
        <p className="max-w-[75ch] text-sm text-muted-foreground">
          <span>An account assigned to a pool reaches its provider from the pool&apos;s address instead of this server&apos;s. Assign one in the account&apos;s settings under</span>{" "}
          <Link href={shellPath("/dashboard/providers")} className="rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">Providers</Link>.
        </p>
      ) : null}

      {store.loadError ? (
        <Alert variant="destructive">
          <AlertTitle>The pools did not load</AlertTitle>
          <AlertDescription>
            <p>{store.loadError}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={store.reload}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {store.loading ? (
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-6" role="status" aria-label="Loading pools">
          {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-10" />)}
        </div>
      ) : pools.length === 0 ? (
        store.loadError ? null : (
          <div className="rounded-lg border border-border bg-card">
            <EmptyState
              icon="lan"
              title="Every account connects from this server"
              description="A pool is another outbound address: a proxy you already have, or a relay deployed to your own cloud account. Assign it to accounts so providers see that address instead."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={add}>Add pool</Button>
                  <Button variant="outline" onClick={() => setDialog({ kind: "import" })}>Import list</Button>
                </div>
              }
            />
          </div>
        )
      ) : (
        <section aria-label="Pools" className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex min-h-[4.25rem] flex-wrap items-center gap-3 border-b border-border px-5 py-4 sm:px-6">
            {selectedIds.length > 0 ? (
              <>
                <p className="mr-auto text-sm">
                  <span className="font-semibold">{selectedIds.length}</span> <span>selected</span>
                </p>
                <Button size="sm" variant="outline" onClick={testSelected} disabled={locked}>Test</Button>
                <Button size="sm" variant="outline" onClick={() => store.setManyActive(selectedIds, true)} disabled={locked}>Turn on</Button>
                <Button size="sm" variant="outline" onClick={() => store.setManyActive(selectedIds, false)} disabled={locked}>Turn off</Button>
                <Button size="sm" variant="outline" onClick={() => askDelete(visible.filter((pool) => selectedIds.includes(pool.id)))} disabled={locked}>Delete</Button>
                <Button size="sm" variant="ghost" onClick={clearSelection} disabled={locked}>Clear</Button>
              </>
            ) : (
              <>
                <label className="relative block w-full sm:w-64">
                  <span className="sr-only">Search pools</span>
                  <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or address" className="pl-9" />
                </label>
                <SegmentedControl
                  ariaLabel="Status"
                  value={status}
                  onChange={(next) => {
                    setStatus(next);
                    clearSelection();
                  }}
                  options={[
                    { value: "all", label: <><span>All</span> <span>{pools.length}</span></> },
                    { value: "enabled", label: <><span>On</span> <span>{inUse}</span></> },
                    { value: "disabled", label: <><span>Off</span> <span>{pools.length - inUse}</span></> },
                  ]}
                />
                <Button size="sm" variant="outline" className="ml-auto" onClick={testSelected} disabled={locked || visible.length === 0} title="A failed test turns the pool off, a passed one turns it on">
                  <Activity aria-hidden />
                  {store.progress ? (
                    <span><span>Testing</span> <span>{store.progress.current}/{store.progress.total}</span></span>
                  ) : (
                    <span>Test all shown</span>
                  )}
                </Button>
              </>
            )}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title="No pool matches"
              description="Try a shorter name, or clear the filters."
              action={<Button variant="outline" onClick={() => { setQuery(""); setStatus("all"); }}>Clear filters</Button>}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allSelected ? true : selectedIds.length > 0 ? "indeterminate" : false}
                      disabled={locked}
                      onClick={() => {
                        setSelection(allSelected ? [] : visible.map((pool) => pool.id));
                        anchorRef.current = null;
                      }}
                      aria-label="Select all shown"
                    />
                  </TableHead>
                  <TableHead>Pool</TableHead>
                  <TableHead className="max-md:hidden">Type</TableHead>
                  <TableHead className="max-lg:hidden">Last test</TableHead>
                  <TableHead numeric className="max-md:hidden">Accounts</TableHead>
                  <TableHead className="text-right">In use</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((pool) => (
                  <PoolRow
                    key={pool.id}
                    pool={pool}
                    selected={selectedIds.includes(pool.id)}
                    locked={locked}
                    testing={store.testing.has(pool.id)}
                    onSelect={(checked, shiftKey) => select(pool.id, checked, shiftKey)}
                    onToggle={(next) => store.setActive(pool, next)}
                    onTest={() => store.test([pool])}
                    onEdit={() => setDialog({ kind: "form", pool })}
                    onDelete={() => askDelete([pool])}
                    onShowAccounts={() => setDialog({ kind: "accounts", pool })}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      )}

      {dialog?.kind === "form" ? <PoolFormDialog pool={dialog.pool} onSave={store.save} onClose={close} /> : null}
      {dialog?.kind === "accounts" ? <PoolAccountsDialog pool={dialog.pool} onRelease={store.releaseAccounts} onClose={close} /> : null}
      {dialog?.kind === "import" ? <ImportDialog onImport={store.importEntries} onClose={close} /> : null}
      {dialog?.kind === "relay" ? <DeployRelayDialog relay={dialog.relay} onDeploy={store.deploy} onClose={close} /> : null}
      <ConfirmModal
        isOpen={dialog?.kind === "delete"}
        onClose={close}
        onConfirm={async () => {
          const ids = dialog.pools.map((pool) => pool.id);
          await store.removeMany(ids);
          clearSelection();
          close();
        }}
        loading={store.busy}
        title={dialog?.pools?.length > 1 ? "Delete these pools?" : "Delete this pool?"}
        message={
          dialog?.kind === "delete" ? (
            <>
              <span className="font-medium text-foreground" data-i18n-skip>{dialog.pools.length > 3 ? dialog.pools.length : dialog.pools.map((pool) => pool.name).join(", ")}</span>{" "}
              <span>will be removed from Router2k. A deployed relay keeps running in your cloud account until you delete it there.</span>
              {dialog.kept ? <> <span>Pools that accounts still use are kept:</span> <span>{dialog.kept}</span>.</> : null}
            </>
          ) : null
        }
        confirmText="Delete"
      />
    </div>
  );
}
