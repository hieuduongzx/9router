"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, RefreshCw, Search, UserPlus } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import { ConfirmModal } from "@/shared/components/Modal";
import Select from "@/shared/components/Select";
import { PageActions } from "@/shared/components/shell/PageTitle";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import UsageFilterBar, { describeUsageWindow, useUsageFacets, usageFiltersToParams } from "@/shared/components/UsageFilterBar";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import AccountConfirm from "./components/AccountConfirm";
import AccountsTable from "./components/AccountsTable";
import CreateAccountModal from "./components/CreateAccountModal";
import CreditAdjustModal from "./components/CreditAdjustModal";
import PasswordResetModal from "./components/PasswordResetModal";
import { patchAccount } from "./components/accountApi";
import { downloadAccountsCsv } from "./components/accountsCsv";
import { COST_FORMAT, LOW_CREDIT_CENTS, NUMBER_FORMAT, balanceState, formatCredit } from "./components/userFormat";

/** Accounts are long-lived, so a month of history is the useful default here. */
const DEFAULT_PERIOD = "30d";
const NO_FILTERS = { role: "", status: "", activity: "", balance: "" };
const DEFAULT_SORT = { key: "joined", direction: "desc" };

const time = (value) => (value ? new Date(value).getTime() : 0);
const SORT_VALUES = {
  name: (user) => String(user.username || "").toLowerCase(),
  joined: (user) => time(user.createdAt),
  balance: (user) => user.creditCents || 0,
  spend: (user) => user.costInPeriod || 0,
  requests: (user) => user.requestsInPeriod || 0,
  tokens: (user) => user.tokensInPeriod || 0,
  active: (user) => time(user.lastUsedAt),
};
const SORT_OPTIONS = [
  { value: "joined:desc", label: "Newest first" },
  { value: "joined:asc", label: "Oldest first" },
  { value: "name:asc", label: "Name, A to Z" },
  { value: "name:desc", label: "Name, Z to A" },
  { value: "balance:desc", label: "Highest balance" },
  { value: "balance:asc", label: "Lowest balance" },
  { value: "spend:desc", label: "Highest spend" },
  { value: "spend:asc", label: "Lowest spend" },
  { value: "requests:desc", label: "Most requests" },
  { value: "requests:asc", label: "Fewest requests" },
  { value: "tokens:desc", label: "Most tokens" },
  { value: "tokens:asc", label: "Fewest tokens" },
  { value: "active:desc", label: "Latest request first" },
  { value: "active:asc", label: "Longest idle first" },
];

const FILTERS = [
  { key: "role", label: "Role", options: [{ value: "", label: "All roles" }, { value: "admin", label: "Administrators" }, { value: "user", label: "Users" }] },
  { key: "status", label: "Status", options: [{ value: "", label: "Any status" }, { value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }] },
  { key: "balance", label: "Balance", options: [{ value: "", label: "Any balance" }, { value: "empty", label: "Empty" }, { value: "low", label: `Under ${formatCredit(LOW_CREDIT_CENTS)}` }] },
  { key: "activity", label: "Activity", options: [{ value: "", label: "Any activity" }, { value: "used", label: "Made requests" }, { value: "idle", label: "No requests" }] },
];

function matches(user, filters, needle) {
  if (filters.role && user.role !== filters.role) return false;
  if (filters.status && (filters.status === "active") !== Boolean(user.isActive)) return false;
  if (filters.activity && (filters.activity === "used") !== (user.requestsInPeriod || 0) > 0) return false;
  if (filters.balance === "empty" && balanceState(user) !== "empty") return false;
  if (filters.balance === "low" && !balanceState(user)) return false;
  return !needle || [user.username, user.email, user.id].some((field) => String(field || "").toLowerCase().includes(needle));
}

export default function UsersPageClient() {
  const router = useRouter();
  const params = useSearchParams();
  const shellPath = useShellPath();
  const usersHref = shellPath("/dashboard/users");
  const { copy } = useCopyToClipboard();
  const facets = useUsageFacets({ scope: "system" });

  const [users, setUsers] = useState(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [unassignedKeyCount, setUnassignedKeyCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  // The overview links here with a filter already chosen, for example `?balance=empty`.
  const [search, setSearch] = useState(() => params.get("q") || "");
  const [filters, setFilters] = useState(() =>
    Object.fromEntries(FILTERS.map(({ key, options }) => {
      const value = params.get(key) || "";
      return [key, options.some((option) => option.value === value) ? value : ""];
    })),
  );
  const [usageFilters, setUsageFilters] = useState({ period: DEFAULT_PERIOD, startDate: "", endDate: "", model: "", provider: "", status: "", userId: "" });
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const [createOpen, setCreateOpen] = useState(false);
  const [creditTarget, setCreditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [bulkSuspendOpen, setBulkSuspendOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const usageQuery = new URLSearchParams(usageFiltersToParams(usageFilters)).toString();

  const load = useCallback(async (signal) => {
    setRefreshing(true);
    try {
      const response = await fetch(`/api/users?${usageQuery}`, { cache: "no-store", signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      setUsers(data.users || []);
      setCurrentUserId(data.currentUserId || "");
      setUnassignedKeyCount(data.unassignedKeyCount || 0);
      setError("");
    } catch (failure) {
      if (signal?.aborted) return;
      setError(failure.message);
    } finally {
      if (!signal?.aborted) setRefreshing(false);
    }
  }, [usageQuery]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => load(controller.signal), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const read = SORT_VALUES[sort.key];
    const sign = sort.direction === "asc" ? 1 : -1;
    return (users || [])
      .filter((user) => matches(user, filters, needle))
      .sort((a, b) => {
        const left = read(a);
        const right = read(b);
        return left === right ? 0 : sign * (left < right ? -1 : 1);
      });
  }, [users, search, filters, sort]);

  const totals = useMemo(() => {
    const list = users || [];
    const sum = (field) => list.reduce((total, user) => total + (user[field] || 0), 0);
    return {
      suspended: list.filter((user) => !user.isActive).length,
      balance: sum("creditCents"),
      requests: sum("requestsInPeriod"),
      cost: sum("costInPeriod"),
    };
  }, [users]);

  const replaceUser = (updated) => {
    if (updated?.id) setUsers((current) => current.map((user) => (user.id === updated.id ? { ...user, ...updated } : user)));
  };

  const reactivate = async (user) => {
    setBusyId(user.id);
    try {
      replaceUser(await patchAccount(user.id, { isActive: true }));
      notify.success("Account reactivated");
    } catch (failure) {
      notify.error(failure.message);
    } finally {
      setBusyId("");
    }
  };

  // Actions only ever touch accounts that are both selected and on screen, never your own.
  const selected = visible.filter((user) => selectedIds.has(user.id));
  const changeable = (isActive) => selected.filter((user) => user.id !== currentUserId && user.isActive !== isActive);
  const setSelectedActive = async (isActive) => {
    setBulkBusy(true);
    const targets = changeable(isActive);
    const failures = [];
    for (const user of targets) {
      try {
        replaceUser(await patchAccount(user.id, { isActive }));
      } catch (failure) {
        failures.push(`${user.username}: ${failure.message}`);
      }
    }
    setBulkBusy(false);
    setBulkSuspendOpen(false);
    if (failures.length) notify.error(failures.join("; "), "Some accounts were not changed");
    else notify.success(isActive ? "Accounts reactivated" : "Accounts suspended");
  };

  const changeSort = (key) =>
    setSort((current) => {
      const first = key === "name" ? "asc" : "desc";
      if (current.key !== key) return { key, direction: first };
      if (current.direction === first) return { key, direction: first === "asc" ? "desc" : "asc" };
      return DEFAULT_SORT;
    });

  const changeUsageFilters = (next) => {
    // Picking a model or provider asks "who uses it", so accounts that never did are hidden.
    const narrowed = (next.model && next.model !== usageFilters.model) || (next.provider && next.provider !== usageFilters.provider);
    if (narrowed && !filters.activity) setFilters((current) => ({ ...current, activity: "used" }));
    setUsageFilters(next);
  };

  const requestsHref = (userId) => {
    const query = new URLSearchParams({ tab: "requests", userId });
    if (usageFilters.model) query.set("model", usageFilters.model);
    if (usageFilters.provider) query.set("provider", usageFilters.provider);
    return `${shellPath("/dashboard/activity")}?${query}`;
  };

  const confirm = (type, user) => setConfirming({ type, user, keyCount: user.apiKeyCount || 0 });
  const menuFor = (user) => {
    const own = user.id === currentUserId;
    return [
      { label: "View details", icon: "person", onSelect: () => router.push(`${usersHref}/${user.id}`) },
      { label: "View requests", icon: "receipt_long", onSelect: () => router.push(requestsHref(user.id)) },
      { label: "Reset password", icon: "lock_reset", onSelect: () => setResetTarget(user) },
      {
        label: "Copy account ID",
        icon: "content_copy",
        onSelect: () => {
          copy(user.id, user.id);
          notify.success("Account ID copied");
        },
      },
      user.role === "admin"
        ? { label: "Remove administrator access", icon: "shield", disabled: own, onSelect: () => confirm("demote", user) }
        : { label: "Make administrator", icon: "shield", onSelect: () => confirm("promote", user) },
      user.isActive
        ? { label: "Suspend account", icon: "block", danger: true, disabled: own, onSelect: () => confirm("suspend", user) }
        : { label: "Reactivate account", icon: "check_circle", onSelect: () => reactivate(user) },
      { label: "Remove account", icon: "delete", danger: true, disabled: own, onSelect: () => confirm("remove", user) },
    ];
  };

  const filtering = Boolean(search.trim()) || Object.values(filters).some(Boolean);
  const clearFilters = () => {
    setSearch("");
    setFilters(NO_FILTERS);
  };
  const windowLabel = describeUsageWindow(usageFilters);
  const suspendable = changeable(false);
  const reactivatable = changeable(true);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageActions>
        <Button variant="outline" size="icon" onClick={() => load()} disabled={refreshing} aria-label="Refresh accounts" title="Refresh">
          <RefreshCw className={cn(refreshing && "animate-spin")} />
        </Button>
        <Button variant="outline" disabled={visible.length === 0} onClick={() => downloadAccountsCsv(selected.length ? selected : visible, windowLabel)}>
          <Download />
          {selected.length ? "Export selected" : "Export"}
        </Button>
        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus />
          Create account
        </Button>
      </PageActions>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Accounts did not load</AlertTitle>
          <AlertDescription>
            <p>{error}</p>
            <Button variant="outline" size="sm" className="mt-1" onClick={() => load()}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {users ? (
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:flex sm:flex-wrap sm:gap-x-12">
          {[
            ["Accounts", NUMBER_FORMAT.format(users.length), totals.suspended ? `${totals.suspended} suspended` : ""],
            ["Total balance", formatCredit(totals.balance), ""],
            ["Spend", COST_FORMAT.format(totals.cost), windowLabel],
            ["Requests", NUMBER_FORMAT.format(totals.requests), windowLabel],
            ...(unassignedKeyCount ? [["Keys without an account", NUMBER_FORMAT.format(unassignedKeyCount), "Their requests are refused"]] : []),
          ].map(([label, value, detail]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-xl font-semibold tracking-[-0.01em]">{value}</dd>
              {detail ? <dd className="text-sm text-muted-foreground">{detail}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}

      {users || !error ? (
        <div className="@container overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border p-4 sm:px-6">
            <div className="flex flex-col gap-3 @min-[66rem]:flex-row @min-[66rem]:items-center">
              <label className="relative block @min-[66rem]:w-72">
                <span className="sr-only">Search accounts</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Username, email or ID" className="pl-9" />
              </label>
              <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
                {FILTERS.map(({ key, label, options }) => (
                  <Select key={key} aria-label={label} value={filters[key]} onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))} options={options} className="sm:w-40" />
                ))}
                <Select
                  aria-label="Sort by"
                  value={`${sort.key}:${sort.direction}`}
                  onChange={(event) => {
                    const [key, direction] = event.target.value.split(":");
                    setSort({ key, direction });
                  }}
                  options={SORT_OPTIONS}
                  className="col-span-2 sm:w-48 @min-[52rem]:hidden"
                />
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
              <span className="text-sm text-muted-foreground sm:pt-1.5">Usage from</span>
              <UsageFilterBar value={usageFilters} onChange={changeUsageFilters} facets={facets} fields={["period", "model", "provider"]} className="min-w-0 flex-1" />
              <p className="text-sm text-muted-foreground sm:pt-1.5" aria-live="polite">
                {users ? `${visible.length} of ${users.length} accounts` : ""}
              </p>
            </div>
          </div>

          {selected.length > 0 ? (
            <div role="region" aria-label="Selected accounts" className="flex flex-wrap items-center gap-2 border-b border-border bg-muted px-4 py-2.5 sm:px-6">
              <span className="mr-2 text-sm font-semibold">{`${selected.length} selected`}</span>
              <Button size="sm" variant="outline" disabled={bulkBusy || !suspendable.length} onClick={() => setBulkSuspendOpen(true)}>Suspend</Button>
              <Button size="sm" variant="outline" disabled={bulkBusy || !reactivatable.length} onClick={() => setSelectedActive(true)}>Reactivate</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>Clear selection</Button>
              {selected.some((user) => user.id === currentUserId) ? <span className="text-sm text-muted-foreground">Your own account is skipped.</span> : null}
            </div>
          ) : null}

          {!users ? (
            <div className="grid gap-3 p-6" role="status" aria-label="Loading accounts">
              {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-12" />)}
            </div>
          ) : visible.length === 0 ? (
            filtering ? (
              <EmptyState compact title="No account matches" description="Try a shorter name, or clear the filters." action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>} />
            ) : (
              <EmptyState compact title="No accounts yet" description="Create an account to give someone a balance and their own API keys." action={<Button onClick={() => setCreateOpen(true)}>Create account</Button>} />
            )
          ) : (
            <AccountsTable
              users={visible}
              currentUserId={currentUserId}
              busyId={busyId}
              selectedIds={selectedIds}
              onToggle={(id) =>
                setSelectedIds((current) => {
                  const next = new Set(current);
                  if (!next.delete(id)) next.add(id);
                  return next;
                })
              }
              onToggleAll={() => setSelectedIds(selected.length === visible.length ? new Set() : new Set(visible.map((user) => user.id)))}
              sort={sort}
              onSort={changeSort}
              hrefFor={(user) => `${usersHref}/${user.id}`}
              requestsHref={requestsHref}
              menuFor={menuFor}
              onAdjust={setCreditTarget}
            />
          )}
        </div>
      ) : null}

      {createOpen ? <CreateAccountModal onClose={() => setCreateOpen(false)} onCreated={() => load()} /> : null}
      {creditTarget ? <CreditAdjustModal user={creditTarget} onClose={() => setCreditTarget(null)} onUpdated={replaceUser} /> : null}
      {resetTarget ? <PasswordResetModal user={resetTarget} onClose={() => setResetTarget(null)} onUpdated={replaceUser} /> : null}
      <AccountConfirm
        request={confirming}
        onClose={() => setConfirming(null)}
        onUpdated={replaceUser}
        onRemoved={(removed) => setUsers((current) => current.filter((user) => user.id !== removed.id))}
      />
      <ConfirmModal
        isOpen={bulkSuspendOpen}
        onClose={() => !bulkBusy && setBulkSuspendOpen(false)}
        onConfirm={() => setSelectedActive(false)}
        title={suspendable.length === 1 ? "Suspend 1 account?" : `Suspend ${suspendable.length} accounts?`}
        message={`${suspendable.map((user) => user.username).join(", ")}: signed out, and every request with their API keys is refused. Balances and history are kept, and you can reactivate them at any time.`}
        confirmText="Suspend accounts"
        loading={bulkBusy}
      />
    </div>
  );
}
