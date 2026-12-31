"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Search } from "lucide-react";

import AutoPingScheduleModal from "@/app/(dashboard)/dashboard/providers/[id]/AutoPingScheduleModal";
import EditConnectionModal from "@/shared/components/EditConnectionModal";
import EmptyState from "@/shared/components/EmptyState";
import { ConfirmModal } from "@/shared/components/Modal";
import Select from "@/shared/components/Select";
import StatTile from "@/shared/components/StatTile";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { AI_PROVIDERS } from "@/shared/constants/providers";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { notify } from "@/store/notificationStore";

import AccountRow from "./AccountRow";
import QuotaPagination from "./QuotaPagination";
import RefreshControls from "./RefreshControls";
import ResetCreditsDialog from "./ResetCreditsDialog";
import UsageCredentialModal from "./UsageCredentialModal";
import {
  SORT_OPTIONS,
  autoPingSummary,
  formatClaudeResetClears,
  formatCreditDate,
  isEnabled,
  providerLabel,
  resetCredits,
  sortAccounts,
  summarize,
} from "./accounts";
import { useQuotaAccounts } from "./useQuotaAccounts";
import {
  ACCOUNT_FILTER_OPTIONS,
  SHOW_ACCOUNT_NAMES_STORAGE_KEY,
  concealConnectionIdentity,
  formatResetTime,
  getAccountIdentity,
  getConnectionLabel,
  getQuotaAvailability,
  getShowAccountNamesPreference,
  removeConcealedNameUpdate,
} from "./utils";

/** A fact about several accounts with the one action that settles it. */
function BulkNotice({ count, children, action, onAction, busy }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-muted px-5 py-3 text-sm sm:px-6">
      <p>
        <span className="font-semibold">{count}</span> <span>{children}</span>
      </p>
      <Button size="sm" variant="outline" onClick={onAction} disabled={busy}>{action}</Button>
    </div>
  );
}

/** Narrows the list below to the accounts a figure counted. */
function ShowThese({ count, active, onChange }) {
  if (!count) return null;
  return (
    <Button size="xs" className="-my-1" variant={active ? "default" : "outline"} aria-pressed={active} onClick={() => onChange(!active)}>
      {active ? "Show all" : "Show them"}
    </Button>
  );
}

/** Which upstream accounts are running out, and when each one comes back. */
export default function ProviderLimits() {
  const shellPath = useShellPath();
  const { copy } = useCopyToClipboard();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // `?provider=` deep-links to one provider and follows the filter (#4217).
  const [providerFilter, setProviderFilterState] = useState(() => searchParams?.get("provider") || "all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [sort, setSort] = useState("urgent");
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState(""); // "low" or "unread" after a click on that figure
  const [showNames, setShowNames] = useState(true);
  const [proxyPools, setProxyPools] = useState([]);
  const [dialog, setDialog] = useState(null); // { kind, connection }

  const quota = useQuotaAccounts({ providerFilter, accountFilter });
  const { connections, quotaData, errors, setPage } = quota;

  const setProviderFilter = useCallback(
    (value) => {
      setPage(1);
      setProviderFilterState(value);
      const params = new URLSearchParams(searchParams?.toString() || "");
      if (value === "all") params.delete("provider");
      else params.set("provider", value);
      router.replace(params.toString() ? `${pathname}?${params.toString()}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams, setPage],
  );

  useEffect(() => {
    queueMicrotask(() => setShowNames(getShowAccountNamesPreference(window.localStorage.getItem(SHOW_ACCOUNT_NAMES_STORAGE_KEY))));
    let cancelled = false;
    fetch("/api/proxy-pools?isActive=true", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled && data?.proxyPools) setProxyPools(data.proxyPools);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleNames = () => {
    setShowNames(!showNames);
    window.localStorage.setItem(SHOW_ACCOUNT_NAMES_STORAGE_KEY, String(!showNames));
  };

  const identities = useMemo(
    () => new Map(connections.map((connection, index) => [connection.id, getAccountIdentity(connection, showNames, index)])),
    [connections, showNames],
  );
  const nameOf = (connection) => identities.get(connection?.id)?.primary || providerLabel(connection?.provider);

  const summary = useMemo(() => summarize(connections, quotaData, errors), [connections, quotaData, errors]);
  const onlyIds = only === "low" ? summary.lowIds : only === "unread" ? summary.unreadIds : null;

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    // Rows keep the server's order until every quota is in, instead of jumping one by one.
    const sorted = quota.settled ? sortAccounts(connections, quotaData, sort) : connections;
    // Refreshing can empty the set; the whole list is then more use than none.
    const ordered = onlyIds?.size ? sorted.filter(({ id }) => onlyIds.has(id)) : sorted;
    if (!needle) return ordered;
    return ordered.filter((connection) =>
      [providerLabel(connection.provider), connection.provider, ...(showNames ? [connection.name, connection.email, connection.displayName] : [identities.get(connection.id)?.primary])]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [connections, quotaData, quota.settled, sort, query, showNames, identities, onlyIds]);

  const availability = (connection) => getQuotaAvailability(quotaData[connection.id]?.quotas);
  const emptyIds = visible.filter((connection) => isEnabled(connection) && availability(connection) === "depleted").map(({ id }) => id);
  const backIds = visible.filter((connection) => !isEnabled(connection) && availability(connection) === "available").map(({ id }) => id);

  const filtered = providerFilter !== "all" || accountFilter !== "all" || Boolean(query.trim()) || Boolean(onlyIds?.size);
  const clearFilters = () => {
    setQuery("");
    setOnly("");
    setAccountFilter("all");
    setProviderFilter("all");
  };
  const close = () => setDialog(null);
  const is = (kind) => dialog?.kind === kind;
  const target = dialog?.connection;

  if (!quota.listLoading && !quota.listError && quota.totals.eligibleConnections === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <EmptyState
          icon="gauge"
          title="No account reports a quota yet"
          description="Connect a provider that publishes its limits, such as Claude, Codex, OpenRouter or Ollama. Its limits and reset times then appear here."
          action={<Button asChild><Link href={shellPath("/dashboard/providers")}>Go to providers</Link></Button>}
        />
      </div>
    );
  }

  const providerChoices = [...new Set([...quota.providerOptions, ...(providerFilter === "all" ? [] : [providerFilter])])]
    .map((id) => ({ value: id, label: providerLabel(id) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const waiting = !quota.settled;
  const figure = (value) => (waiting ? <Skeleton className="my-1 inline-block h-7 w-10" /> : value);

  return (
    <div className="flex flex-col gap-6">
      <RefreshControls
        autoRefresh={quota.autoRefresh}
        onAutoRefresh={quota.setAutoRefresh}
        refreshing={quota.refreshingAll || quota.listLoading}
        onRefresh={() => quota.refreshAll(true)}
        cycle={quota.cycle}
      />

      <div className="tile-grid sm:grid-cols-3 sm:divide-x sm:divide-border max-sm:divide-y max-sm:divide-border">
        <StatTile label="Running low" value={figure(summary.lowIds.size)} sub={<span>20% or less left on a limit</span>} action={waiting ? null : <ShowThese count={summary.lowIds.size} active={only === "low"} onChange={(next) => setOnly(next ? "low" : "")} />} />
        <StatTile
          label="Next reset"
          value={figure(summary.nextReset ? formatResetTime(new Date(summary.nextReset.resetAt).toISOString()) : "None due")}
          sub={summary.nextReset ? <span data-i18n-skip>{`${providerLabel(summary.nextReset.connection.provider)}, ${nameOf(summary.nextReset.connection)}`}</span> : <span>Counts accounts running low</span>}
        />
        <StatTile label="No figures" value={figure(summary.unreadIds.size)} sub={<span>Accounts in use that report no limits</span>} action={waiting ? null : <ShowThese count={summary.unreadIds.size} active={only === "unread"} onChange={(next) => setOnly(next ? "unread" : "")} />} />
      </div>

      {quota.listError ? (
        <Alert variant="destructive">
          <AlertTitle>The account list did not load</AlertTitle>
          <AlertDescription>
            <p>{quota.listError}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => quota.refreshAll(true)} disabled={quota.refreshingAll}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <section aria-label="Accounts" className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4 sm:px-6">
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">Search accounts</span>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Account or provider" className="pl-9" />
          </label>
          <Select
            aria-label="Provider"
            value={providerFilter}
            onChange={(event) => setProviderFilter(event.target.value)}
            options={[{ value: "all", label: "All providers" }, ...providerChoices]}
            className="min-w-0 flex-1 sm:w-44 sm:flex-none"
          />
          <Select
            aria-label="Account status"
            value={accountFilter}
            onChange={(event) => {
              setPage(1);
              setAccountFilter(event.target.value);
            }}
            options={ACCOUNT_FILTER_OPTIONS}
            className="min-w-0 flex-1 sm:w-40 sm:flex-none"
          />
          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            <Select aria-label="Order" value={sort} onChange={(event) => setSort(event.target.value)} options={SORT_OPTIONS} className="min-w-0 flex-1 sm:w-44 sm:flex-none" />
            <Button
              size="icon"
              variant="ghost"
              onClick={toggleNames}
              aria-pressed={!showNames}
              aria-label="Hide account names"
              title={showNames ? "Hide account names" : "Show account names"}
            >
              {showNames ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
            </Button>
          </div>
        </div>

        {!waiting && emptyIds.length > 0 ? (
          <BulkNotice count={emptyIds.length} action="Turn off" onAction={() => quota.setManyActive(emptyIds, false)} busy={quota.bulkBusy}>
            in use with 5% or less left on a limit
          </BulkNotice>
        ) : null}
        {!waiting && backIds.length > 0 ? (
          <BulkNotice count={backIds.length} action="Turn on" onAction={() => quota.setManyActive(backIds, true)} busy={quota.bulkBusy}>
            turned off but has quota again
          </BulkNotice>
        ) : null}

        {quota.listLoading && connections.length === 0 ? (
          <div className="divide-y divide-border" role="status" aria-label="Loading accounts">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="grid gap-4 px-5 py-6 sm:px-6 xl:grid-cols-[13rem_minmax(0,1fr)] xl:gap-6">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-7" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          quota.listError ? null : (
            <EmptyState
              title="No account matches"
              description="Try another provider or status, or clear the filters."
              action={filtered ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : null}
            />
          )
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((connection) => {
              const entry = quotaData[connection.id];
              const credits = resetCredits(connection, entry);
              return (
                <AccountRow
                  key={connection.id}
                  connection={connection}
                  identity={identities.get(connection.id)}
                  entry={entry}
                  loading={Boolean(quota.loading[connection.id])}
                  error={errors[connection.id]}
                  busy={quota.busyId === connection.id || quota.bulkBusy}
                  quotaVisibility={quota.quotaVisibility}
                  autoPing={autoPingSummary(connection, quota.autoPingConfigs)}
                  credits={credits}
                  providerHref={shellPath(`/dashboard/providers/${encodeURIComponent(connection.provider)}`)}
                  onRefresh={() => quota.refreshOne(connection)}
                  onToggle={(next) => quota.setActive(connection, next)}
                  onEdit={() => setDialog({ kind: "edit", connection: showNames ? connection : concealConnectionIdentity(connection, nameOf(connection)) })}
                  onDelete={() => setDialog({ kind: "delete", connection })}
                  onAutoPing={() => setDialog({ kind: "auto-ping", connection })}
                  onUseReset={() => setDialog({ kind: "use-reset", connection })}
                  onViewResets={() => setDialog({ kind: "resets", connection })}
                  onCopyArn={() => {
                    copy(connection.providerSpecificData.profileArn);
                    notify.success("Profile ARN copied");
                  }}
                  onLimitShown={(limit, shown) => quota.setLimitShown(connection.provider, limit, shown)}
                  onAddCredential={() => setDialog({ kind: "credential", connection })}
                />
              );
            })}
          </ul>
        )}

        {quota.pagination.totalPages > 1 && sort !== "provider" ? (
          <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground sm:px-6">
            Search and order apply to the accounts on this page. Show more per page to compare them all.
          </p>
        ) : null}
        <QuotaPagination
          pagination={quota.pagination}
          pageSize={quota.pageSize}
          disabled={quota.listLoading || quota.refreshingAll}
          onPage={setPage}
          onPageSize={quota.setPageSize}
        />
      </section>

      <ConfirmModal
        isOpen={is("delete")}
        onClose={close}
        onConfirm={async () => {
          await quota.remove(target);
          close();
        }}
        loading={Boolean(quota.busyId)}
        title="Delete this account?"
        message={target ? <><span className="font-medium text-foreground" data-i18n-skip>{nameOf(target)}</span> <span>is removed with its stored sign-in. Routes that use it fall back to other accounts.</span></> : null}
        confirmText="Delete account"
      />

      <ConfirmModal
        isOpen={is("use-reset")}
        onClose={() => {
          if (!quota.busyId) close();
        }}
        onConfirm={async () => {
          await quota.spendReset(target);
          close();
        }}
        loading={Boolean(quota.busyId)}
        title="Use one limit reset?"
        message={
          is("use-reset")
            ? (() => {
                const { count, credits } = resetCredits(target, quotaData[target.id]) || { count: 0 };
                return target.provider === "claude"
                  ? `This refills your ${formatClaudeResetClears(credits?.clears)} now for ${nameOf(target)}. Your weekly reset day stays ${formatCreditDate(credits?.weeklyResetsAt)}. Resets left: ${count}. This cannot be undone.`
                  : `This uses one Codex reset credit for ${nameOf(target)}. Credits left: ${count}. This cannot be undone.`;
              })()
            : null
        }
        confirmText="Reset limit"
      />

      {is("resets") ? (
        <ResetCreditsDialog connection={target} accountName={nameOf(target)} resetCredits={quotaData[target.id]?.raw?.resetCredits} onClose={close} />
      ) : null}

      <EditConnectionModal
        isOpen={is("edit")}
        connection={is("edit") ? target : null}
        proxyPools={proxyPools}
        onSave={async (changes) => {
          const saved = await quota.update(target, removeConcealedNameUpdate(changes, !showNames));
          if (saved) close();
        }}
        onClose={close}
      />

      {is("auto-ping") ? (
        <AutoPingScheduleModal
          isOpen
          onClose={close}
          connection={showNames ? target : concealConnectionIdentity(target, nameOf(target))}
          reactive={quota.autoPingConfigs[target.provider]?.connections?.[target.id] === true}
          schedule={quota.autoPingConfigs[target.provider]?.schedules?.[target.id] || null}
          onSave={(result) => quota.saveAutoPing(target, result)}
        />
      ) : null}

      {is("credential") ? (
        <UsageCredentialModal
          isOpen
          connection={target}
          credential={AI_PROVIDERS?.[target.provider]?.usageCredential}
          onClose={close}
          onSaved={() => quota.refreshOne(target)}
        />
      ) : null}
    </div>
  );
}
