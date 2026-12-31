"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import PropTypes from "prop-types";
import { Check, Copy, RefreshCw } from "lucide-react";

import RequestDetailsTab from "@/app/(dashboard)/dashboard/usage/components/RequestDetailsTab";
import { SettingGroup, SettingRow } from "@/app/(dashboard)/dashboard/settings/components/SettingRow";
import Avatar from "@/shared/components/Avatar";
import Badge from "@/shared/components/Badge";
import PeriodDropdown from "@/shared/components/PeriodDropdown";
import { PageActions } from "@/shared/components/shell/PageTitle";
import StatTile from "@/shared/components/StatTile";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import UsageFilterBar, { EMPTY_USAGE_FILTERS, useUsageFacets } from "@/shared/components/UsageFilterBar";
import { USAGE_PERIOD_VALUES, getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { getRelativeTime } from "@/shared/utils";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import AccountConfirm from "../components/AccountConfirm";
import ActionMenu from "../components/ActionMenu";
import CreditAdjustModal from "../components/CreditAdjustModal";
import EditIdentityModal from "../components/EditIdentityModal";
import PasswordResetModal from "../components/PasswordResetModal";
import { patchAccount } from "../components/accountApi";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, balanceState, formatCredit, formatDateTime } from "../components/userFormat";
import CreditHistory from "./components/CreditHistory";
import KeysPanel from "./components/KeysPanel";
import { ModelUsage, RecentRequests } from "./components/UsageLists";

/** Accounts are long-lived, so a month of history is the useful default here. */
const DEFAULT_PERIOD = "30d";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "keys", label: "API keys" },
  { value: "credit", label: "Credit" },
  { value: "requests", label: "Requests" },
];

const REQUEST_FILTERS = ["model", "provider", "status"];

function readFilters(params) {
  const period = params.get("period");
  const filters = { ...EMPTY_USAGE_FILTERS, period: USAGE_PERIOD_VALUES.includes(period) ? period : DEFAULT_PERIOD };
  for (const key of REQUEST_FILTERS) filters[key] = params.get(key) || "";
  return filters;
}

function CopyButton({ value, copiedId, onCopy, label }) {
  return (
    <Button variant="ghost" size="icon" onClick={() => onCopy(value, label)} aria-label={`Copy ${label}`} title={`Copy ${label}`}>
      {copiedId === label ? <Check /> : <Copy />}
    </Button>
  );
}

CopyButton.propTypes = { value: PropTypes.string, copiedId: PropTypes.string, onCopy: PropTypes.func.isRequired, label: PropTypes.string.isRequired };

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 flex min-h-6 min-w-0 items-center gap-1 text-sm">{children}</dd>
    </div>
  );
}

Fact.propTypes = { label: PropTypes.string.isRequired, children: PropTypes.node };

function balanceNote(user) {
  if (user.role === "admin") return "Administrators keep working at a zero balance.";
  const state = balanceState(user);
  if (state === "empty") return "Requests are refused until credit is added.";
  if (state === "low") return "Running low. Requests are refused at zero.";
  return "Requests are charged to this balance.";
}

export default function UserDetailsClient({ initialUser, currentUserId }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const shellPath = useShellPath();
  const { copied, copy } = useCopyToClipboard();

  const [user, setUser] = useState(initialUser);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState("");
  const [confirming, setConfirming] = useState(null);

  const search = params.toString();
  const requested = params.get("tab");
  const tab = TABS.some((item) => item.value === requested) ? requested : "overview";
  const requestFilters = useMemo(() => readFilters(new URLSearchParams(search)), [search]);
  const { period } = requestFilters;

  // Tab, time range and request filters live in the URL, so a number can link to what is behind it.
  const urlFor = (next) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ tab, period, ...next })) {
      if (value && value !== "overview" && !(key === "period" && value === DEFAULT_PERIOD)) query.set(key, value);
    }
    return query.size ? `${pathname}?${query}` : pathname;
  };
  const show = (next) => window.history.replaceState(null, "", urlFor(next));
  const setTab = (value) => show({ tab: value });
  const setRequestFilters = ({ model, provider, status }) => show({ model, provider, status });
  const setPeriod = (value) => {
    const { model, provider, status } = requestFilters;
    show({ model, provider, status, period: value });
  };
  const facets = useUsageFacets({ userId: initialUser.id, enabled: tab === "requests" });

  const isCurrent = user.id === currentUserId;

  // One reload at a time: a slower, older answer must not replace newer figures.
  const pending = useRef(null);
  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    pending.current = controller;
    setLoading(true);
    try {
      const response = await fetch(`/api/users/${initialUser.id}/details?period=${period}`, { cache: "no-store", signal });
      const body = await response.json().catch(() => ({}));
      if (signal.aborted) return;
      if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
      setData(body);
      if (body.user) setUser(body.user);
      setError("");
    } catch (failure) {
      if (!signal.aborted) setError(failure.message);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [initialUser.id, period]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => {
      clearTimeout(timer);
      pending.current?.abort();
    };
  }, [load]);

  const changeUser = (updated) => {
    setUser(updated);
    // An answer still on its way was read before this change, so it is asked for again.
    if (pending.current) load();
  };

  const reactivate = async () => {
    setSaving(true);
    try {
      changeUser(await patchAccount(user.id, { isActive: true }));
      notify.success("Account reactivated");
    } catch (failure) {
      notify.error(failure.message);
    } finally {
      setSaving(false);
    }
  };

  const stats = data?.stats;
  const apiKeys = data?.apiKeys || [];
  const models = useMemo(() => Object.values(stats?.byModel || {}).sort((a, b) => b.requests - a.requests), [stats]);
  const recentRequests = useMemo(
    () => [...(stats?.recentRequests || [])].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [stats],
  );
  const totalTokens = (stats?.totalPromptTokens || 0) + (stats?.totalCompletionTokens || 0);
  const statusCounts = stats?.byStatus || {};
  const statusTotal = Object.values(statusCounts).reduce((sum, count) => sum + (count || 0), 0);
  const lastRequestAt = models.reduce((latest, model) => (model.lastUsed > latest ? model.lastUsed : latest), "") || null;
  const periodLabel = getUsagePeriodLabel(period);
  const state = balanceState(user);

  const confirm = (type) => setConfirming({ type, user, keyCount: apiKeys.length });
  const menuItems = [
    { label: "Edit username and email", icon: "edit", onSelect: () => setDialog("identity") },
    { label: "Reset password", icon: "lock_reset", onSelect: () => setDialog("password") },
    { label: "Copy account ID", icon: "content_copy", onSelect: () => { copy(user.id, "account ID"); notify.success("Account ID copied"); } },
    user.isActive
      ? { label: "Suspend account", icon: "block", danger: true, disabled: isCurrent || saving, onSelect: () => confirm("suspend") }
      : { label: "Reactivate account", icon: "check_circle", disabled: saving, onSelect: reactivate },
    { label: "Remove account", icon: "delete", danger: true, disabled: isCurrent || saving || !data, onSelect: () => confirm("remove") },
  ];

  const requestsHref = (filters) => urlFor({ tab: "requests", ...filters });
  const outcomes = [["error", "failed"], ["rate_limited", "rate limited"]].filter(([key]) => statusCounts[key]);
  const failureLinks = outcomes.length ? (
    <span className="flex flex-wrap gap-x-3">
      {outcomes.map(([key, label]) => (
        <Link key={key} href={requestsHref({ status: key })} className="touch-target rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
          {`${NUMBER_FORMAT.format(statusCounts[key])} ${label}`}
        </Link>
      ))}
    </span>
  ) : statusTotal ? "None failed" : periodLabel;
  const noUsage = apiKeys.length === 0
    ? { title: "No requests yet", description: "This account has no API key. Its owner creates one after signing in, and requests show up here from then on." }
    : period === "all"
      ? { title: "No requests yet", description: "Requests appear here as soon as they finish." }
      : { title: "No requests in this period", description: "Pick a longer period to see older usage.", action: <Button variant="outline" onClick={() => setPeriod("all")}>Show all time</Button> };

  const figures = [
    ["Requests", NUMBER_FORMAT.format(stats?.totalRequests || 0), failureLinks, "blue"],
    ["Tokens", COMPACT_FORMAT.format(totalTokens), `${COMPACT_FORMAT.format(stats?.totalPromptTokens || 0)} in, ${COMPACT_FORMAT.format(stats?.totalCompletionTokens || 0)} out`, "violet"],
    ["Spend", COST_FORMAT.format(stats?.totalCost || 0), periodLabel, "orange"],
    ["Last request", lastRequestAt ? getRelativeTime(lastRequestAt) : "None", lastRequestAt ? formatDateTime(lastRequestAt) : periodLabel],
  ];

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <PageActions>
        {/* Credit history is always the whole list. */}
        {tab === "credit" ? null : <PeriodDropdown value={period} onChange={setPeriod} />}
        <Button variant="outline" size="icon" disabled={loading} onClick={load} aria-label="Refresh account" title="Refresh">
          <RefreshCw className={cn(loading && "animate-spin")} />
        </Button>
        <ActionMenu items={menuItems} label={`Actions for ${user.username}`} variant="outline" />
      </PageActions>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar name={user.username} size="lg" className="border border-border" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="font-display min-w-0 break-words text-2xl">{user.username}</h2>
              <Badge variant={user.isActive ? "success" : "error"} dot>{user.isActive ? "Active" : "Suspended"}</Badge>
              <Badge variant="outline">{user.role === "admin" ? "Administrator" : "User"}</Badge>
              {isCurrent ? <Badge variant="outline">You</Badge> : null}
              {user.mustChangePassword ? <Badge variant="warning">Temporary password</Badge> : null}
            </div>
            <p className="mt-1.5 break-all text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Balance</p>
              <p className="font-display mt-1 text-3xl tabular-nums">{formatCredit(user.creditCents)}</p>
            </div>
            <Button onClick={() => setDialog("credit")}>Add credit</Button>
          </div>
          <p className={cn("mt-3 text-sm", state === "empty" ? "text-destructive" : state === "low" ? "text-warning" : "text-muted-foreground")}>{balanceNote(user)}</p>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Usage, keys and credit did not load</AlertTitle>
          <AlertDescription>
            <p>{error}</p>
            <Button variant="outline" size="sm" className="mt-1" onClick={load}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList>
          {TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
              {item.value === "keys" && data ? <span className="text-muted-foreground">{apiKeys.length}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab}>
          {!data && !error ? (
            <div className="grid gap-4" role="status" aria-label="Loading account">
              <Skeleton className="h-16" />
              <Skeleton className="h-64 rounded-lg" />
            </div>
          ) : null}

          {data && tab === "overview" ? (
            <div className="flex flex-col gap-8">
              <div className="tile-grid grid-cols-2 divide-border max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r lg:grid-cols-4 lg:divide-x">
                {figures.map(([label, value, detail, tint]) => <StatTile key={label} tint={tint} label={label} value={value} sub={detail} />)}
              </div>
              <div className={cn("grid items-start gap-6", models.length > 0 && "xl:grid-cols-2")}>
                <ModelUsage title="Usage by model" models={models} periodLabel={periodLabel} empty={noUsage} hrefFor={(model) => requestsHref({ model: model.rawModel, provider: model.providerId })} />
                {models.length > 0 ? (
                  <RecentRequests title="Recent activity" requests={recentRequests} action={<Button variant="outline" size="sm" onClick={() => setTab("requests")}>View all</Button>} />
                ) : null}
              </div>
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold">Account information</h3>
                  <Button variant="outline" size="sm" onClick={() => setDialog("identity")}>Edit</Button>
                </div>
                <dl className="grid gap-x-8 gap-y-5 rounded-lg border border-border bg-card p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                  <Fact label="Username"><span className="break-all">{user.username}</span></Fact>
                  <Fact label="Email"><span className="min-w-0 truncate" title={user.email}>{user.email}</span><CopyButton value={user.email} copiedId={copied} onCopy={copy} label="email" /></Fact>
                  <Fact label="Account ID"><code className="min-w-0 truncate font-mono text-sm" title={user.id}>{user.id}</code><CopyButton value={user.id} copiedId={copied} onCopy={copy} label="account ID" /></Fact>
                  <Fact label="Joined">{formatDateTime(user.createdAt)}</Fact>
                  <Fact label="Last changed">{formatDateTime(user.updatedAt)}</Fact>
                  <Fact label="Password">{user.mustChangePassword ? "Must be changed at next sign-in" : "Encrypted · cannot be viewed"}</Fact>
                </dl>
              </section>
            </div>
          ) : null}

          {tab === "overview" && (data || error) ? (
            <div className="mt-8">
              <SettingGroup title="Access" description={isCurrent ? "This is your own account, so its role, status and removal are locked. Another administrator can change them." : undefined}>
                <SettingRow title="Password" description="Set a new password. It has to be changed at the next sign-in.">
                  <Button variant="outline" onClick={() => setDialog("password")}>Reset password</Button>
                </SettingRow>
                <SettingRow title="Role" description={user.role === "admin" ? "Administrators can change every account, credential and setting." : "Users see their own keys, usage and balance."}>
                  <Button variant="outline" disabled={isCurrent || saving} onClick={() => confirm(user.role === "admin" ? "demote" : "promote")}>
                    {user.role === "admin" ? "Remove access" : "Make administrator"}
                  </Button>
                </SettingRow>
                <SettingRow title="Status" description={user.isActive ? "Suspending signs the account out and refuses requests with its keys. Nothing is deleted." : "The account can't sign in, and requests with its keys are refused."}>
                  <Button variant="outline" disabled={isCurrent || saving} onClick={() => (user.isActive ? confirm("suspend") : reactivate())}>{user.isActive ? "Suspend" : "Reactivate"}</Button>
                </SettingRow>
                <SettingRow title="Remove account" description="Deletes the account, its balance, credit history and API keys. This can't be undone.">
                  <Button variant="destructive" disabled={isCurrent || saving || !data} onClick={() => confirm("remove")}>Remove</Button>
                </SettingRow>
              </SettingGroup>
            </div>
          ) : null}

          {data && tab === "keys" ? <KeysPanel userId={user.id} apiKeys={apiKeys} period={period} loading={loading} onChanged={load} /> : null}
          {data && tab === "credit" ? <CreditHistory ledger={data.ledger} onAdjust={() => setDialog("credit")} /> : null}
          {data && tab === "requests" ? (
            <div className="flex min-w-0 flex-col gap-4">
              <UsageFilterBar value={requestFilters} onChange={setRequestFilters} facets={facets} fields={REQUEST_FILTERS} />
              <RequestDetailsTab userId={user.id} filters={requestFilters} onFiltersChange={setRequestFilters} />
            </div>
          ) : null}
        </TabsContent>
      </Tabs>

      {dialog === "credit" ? <CreditAdjustModal user={user} onClose={() => setDialog("")} onUpdated={(updated) => { setUser(updated); load(); }} /> : null}
      {dialog === "password" ? <PasswordResetModal user={user} onClose={() => setDialog("")} onUpdated={changeUser} /> : null}
      {dialog === "identity" ? <EditIdentityModal user={user} onClose={() => setDialog("")} onUpdated={changeUser} /> : null}
      <AccountConfirm request={confirming} onClose={() => setConfirming(null)} onUpdated={changeUser} onRemoved={() => router.push(shellPath("/dashboard/users"))} />
    </div>
  );
}

UserDetailsClient.propTypes = { initialUser: PropTypes.object.isRequired, currentUserId: PropTypes.string };
