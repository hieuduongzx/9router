"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, RefreshCw, Search, UserPlus } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import Select from "@/shared/components/Select";
import { PageActions } from "@/shared/components/shell/PageTitle";
import StatTile from "@/shared/components/StatTile";
import SelectionBar from "@/shared/components/SelectionBar";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import UsageFilterBar, { CUSTOM_PERIOD, describeUsageWindow, useUsageFacets, usageFiltersToParams } from "@/shared/components/UsageFilterBar";
import { USAGE_PERIOD_VALUES } from "@/shared/constants/usagePeriods";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import AccountConfirm from "./components/AccountConfirm";
import AccountsTable from "./components/AccountsTable";
import BulkAccountsModal from "./components/BulkAccountsModal";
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

/** The time range and filters behind the usage columns, as kept in the URL. */
const USAGE_PARAMS = ["period", "startDate", "endDate", "model", "provider"];

function readUsageFilters(params) {
  const period = params.get("period");
  const custom = period === CUSTOM_PERIOD;
  return {
    period: custom || USAGE_PERIOD_VALUES.includes(period) ? period : DEFAULT_PERIOD,
    startDate: custom ? params.get("startDate") || "" : "",
    endDate: custom ? params.get("endDate") || "" : "",
    model: params.get("model") || "",
    provider: params.get("provider") || "",
    status: "",
    userId: "",
  };
}

function readSort(params) {
  const value = params.get("sort");
  if (!SORT_OPTIONS.some((option) => option.value === value)) return DEFAULT_SORT;
  const [key, direction] = value.split(":");
  return { key, direction };
}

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
  const [usageFilters, setUsageFilters] = useState(() => readUsageFilters(params));
  const [sort, setSort] = useState(() => readSort(params));
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const [createOpen, setCreateOpen] = useState(false);
  const [creditTarget, setCreditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [bulk, setBulk] = useState(null);

  const usageQuery = new URLSearchParams(usageFiltersToParams(usageFilters)).toString();

  const listRef = useRef(null);
  // One reload at a time: a slower, older answer must not replace newer figures.
  const loading = useRef(null);
  const load = useCallback(async () => {
    loading.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    loading.current = controller;
    setRefreshing(true);
    try {
      const response = await fetch(`/api/users?${usageQuery}`, { cache: "no-store", signal });
      const data = await response.json().catch(() => ({}));
      if (signal.aborted) return;
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      setUsers(data.users || []);
      setCurrentUserId(data.currentUserId || "");
      setUnassignedKeyCount(data.unassignedKeyCount || 0);
      setError("");
    } catch (failure) {
      if (!signal.aborted) setError(failure.message);
    } finally {
      if (loading.current === controller) {
        loading.current = null;
        setRefreshing(false);
      }
    }
  }, [usageQuery]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => {
      clearTimeout(timer);
      loading.current?.abort();
    };
  }, [load]);

  // Kept in the URL so that Back from an account returns to the same list.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = new URLSearchParams();
      if (search.trim()) next.set("q", search.trim());
      for (const { key } of FILTERS) if (filters[key]) next.set(key, filters[key]);
      for (const key of USAGE_PARAMS) if (usageFilters[key]) next.set(key, usageFilters[key]);
      if (usageFilters.period === DEFAULT_PERIOD) next.delete("period");
      next.set("sort", `${sort.key}:${sort.direction}`);
      if (sort === DEFAULT_SORT) next.delete("sort");
      const query = next.toString();
      const current = window.location.search.replace(/^\?/, "");
      if (query !== current) window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, filters, usageFilters, sort]);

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
      needCredit: list.filter((user) => balanceState(user)).length,
      balance: sum("creditCents"),
      requests: sum("requestsInPeriod"),
      used: list.filter((user) => user.requestsInPeriod > 0).length,
      cost: sum("costInPeriod"),
    };
  }, [users]);

  // An answer still on its way was read before this change, so it is asked for again.
  const reloadPending = () => {
    if (loading.current) load();
  };
  const replaceUser = (updated) => {
    if (updated?.id) setUsers((current) => current.map((user) => (user.id === updated.id ? { ...user, ...updated } : user)));
    reloadPending();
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

  const removed = (user) => {
    setUsers((current) => current.filter((item) => item.id !== user.id));
    setSelectedIds((current) => new Set([...current].filter((id) => id !== user.id)));
    reloadPending();
  };

  // Actions only ever touch accounts that are both selected and on screen. Your own can only get credit.
  const selected = visible.filter((user) => selectedIds.has(user.id));
  const others = selected.filter((user) => user.id !== currentUserId);
  const bulkTargets = {
    credit: selected,
    suspend: others.filter((user) => user.isActive),
    reactivate: others.filter((user) => !user.isActive),
    remove: others,
  };
  const hiddenCount = (users || []).filter((user) => selectedIds.has(user.id)).length - selected.length;
  const startBulk = (type) => {
    const targets = bulkTargets[type];
    // One account gets the dialog its own menu opens, which says more about it.
    if (targets.length > 1) setBulk({ type, users: targets });
    else if (type === "credit") setCreditTarget(targets[0]);
    else if (type === "reactivate") reactivate(targets[0]);
    else confirm(type, targets[0]);
  };
  const finishBulk = (doneIds) => {
    // What failed stays selected, so it can be tried again.
    setSelectedIds((current) => new Set([...current].filter((id) => id !== currentUserId && !doneIds.includes(id))));
    load();
  };
  const selectAll = () => setSelectedIds(new Set(visible.map((user) => user.id)));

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
    // The same window and filters as the number that links here. The account page has no custom dates.
    const query = new URLSearchParams({ tab: "requests", period: usageFilters.period === CUSTOM_PERIOD ? "all" : usageFilters.period });
    if (usageFilters.model) query.set("model", usageFilters.model);
    if (usageFilters.provider) query.set("provider", usageFilters.provider);
    return `${usersHref}/${userId}?${query}`;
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
  const filterTo = (patch) => {
    setSearch("");
    setFilters({ ...NO_FILTERS, ...patch });
  };
  const filterLink = (label, patch) => (
    <button type="button" onClick={() => filterTo(patch)} className="touch-target rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
      {label}
    </button>
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageActions>
        <Button variant="outline" size="icon" onClick={load} disabled={refreshing} aria-label="Refresh accounts" title="Refresh">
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
            <Button variant="outline" size="sm" className="mt-1" onClick={load}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {users ? (
        <div className="tile-grid grid-cols-2 divide-border max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r lg:grid-cols-4 lg:divide-x">
          <StatTile tint="green" label="Accounts" value={NUMBER_FORMAT.format(users.length)} sub={totals.suspended ? filterLink(`${totals.suspended} suspended`, { status: "suspended" }) : "All active"} />
          <StatTile tint="violet" label="Total balance" value={formatCredit(totals.balance)} sub={totals.needCredit ? filterLink(totals.needCredit === 1 ? "1 needs credit" : `${totals.needCredit} need credit`, { balance: "low" }) : "Nobody is running low"} />
          <StatTile tint="orange" label="Spend" value={COST_FORMAT.format(totals.cost)} sub={windowLabel} />
          <StatTile tint="blue" label="Requests" value={NUMBER_FORMAT.format(totals.requests)} sub={totals.used ? filterLink(totals.used === 1 ? "From 1 account" : `From ${totals.used} accounts`, { activity: "used" }) : windowLabel} />
        </div>
      ) : null}

      {unassignedKeyCount ? (
        <Alert>
          <AlertTitle>{unassignedKeyCount === 1 ? "1 key has no account" : `${unassignedKeyCount} keys have no account`}</AlertTitle>
          <AlertDescription>Requests with a key that has no account are refused.</AlertDescription>
        </Alert>
      ) : null}

      {users || !error ? (
        <div ref={listRef} className="@container overflow-hidden rounded-lg border border-border bg-card">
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
              onToggleAll={() => (selected.length === visible.length ? setSelectedIds(new Set()) : selectAll())}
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

      {selected.length > 0 ? (
        <SelectionBar
          label="Selected accounts"
          listRef={listRef}
          count={selected.length}
          total={visible.length}
          onSelectAll={selectAll}
          onClear={() => setSelectedIds(new Set())}
          note={others.length < selected.length || hiddenCount ? (
            <>
              {others.length < selected.length ? <p>Your own account can only get credit.</p> : null}
              {hiddenCount ? <p>{hiddenCount === 1 ? "1 more is hidden by the filters and is left alone." : `${hiddenCount} more are hidden by the filters and are left alone.`}</p> : null}
            </>
          ) : null}
        >
          <Button variant="outline" onClick={() => startBulk("credit")}>Add credit</Button>
          {bulkTargets.suspend.length ? <Button variant="outline" onClick={() => startBulk("suspend")}>Suspend</Button> : null}
          {bulkTargets.reactivate.length ? <Button variant="outline" onClick={() => startBulk("reactivate")}>Reactivate</Button> : null}
          <Button variant="outline" className="text-destructive" disabled={!others.length} onClick={() => startBulk("remove")}>Remove</Button>
        </SelectionBar>
      ) : null}

      {createOpen ? <CreateAccountModal onClose={() => setCreateOpen(false)} onCreated={load} /> : null}
      {creditTarget ? <CreditAdjustModal user={(users || []).find((user) => user.id === creditTarget.id) || creditTarget} onClose={() => setCreditTarget(null)} onUpdated={replaceUser} /> : null}
      {resetTarget ? <PasswordResetModal user={resetTarget} onClose={() => setResetTarget(null)} onUpdated={replaceUser} /> : null}
      <AccountConfirm
        request={confirming}
        onClose={() => setConfirming(null)}
        onUpdated={replaceUser}
        onRemoved={removed}
      />
      {bulk ? <BulkAccountsModal type={bulk.type} users={bulk.users} onClose={() => setBulk(null)} onUpdated={replaceUser} onRemoved={removed} onDone={finishBulk} /> : null}
    </div>
  );
}
