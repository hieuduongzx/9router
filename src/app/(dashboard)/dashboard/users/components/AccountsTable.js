"use client";

import Link from "next/link";
import PropTypes from "prop-types";

import Avatar from "@/shared/components/Avatar";
import Badge from "@/shared/components/Badge";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, ariaSort } from "@/shared/components/ui/table";
import { getRelativeTime } from "@/shared/utils";
import { cn } from "@/shared/utils/cn";
import ActionMenu from "./ActionMenu";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, balanceState, formatCredit, formatDate, formatDateTime } from "./userFormat";
import { Checkbox } from "@/shared/components/ui/checkbox";

const FIGURE_LINK = "touch-target rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60";

function Identity({ user, href, isCurrent }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={user.username} size="sm" className={cn("border border-border", !user.isActive && "opacity-60")} />
      <span className="block min-w-0">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={href} className="truncate rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60">
            {user.username}
          </Link>
          {user.role === "admin" ? <Badge size="sm" variant="secondary">Administrator</Badge> : null}
          {isCurrent ? <Badge size="sm" variant="outline">You</Badge> : null}
          {user.isActive ? null : <Badge size="sm" variant="error">Suspended</Badge>}
          {user.mustChangePassword ? <Badge size="sm" variant="warning">Temporary password</Badge> : null}
        </span>
        <span className="block truncate text-sm text-muted-foreground" title={user.email}>{user.email}</span>
      </span>
    </span>
  );
}

function Balance({ user }) {
  const state = balanceState(user);
  return (
    <>
      <span className="block font-semibold">{formatCredit(user.creditCents)}</span>
      {state ? (
        <span className={cn("block text-xs", state === "empty" ? "text-destructive" : "text-warning")}>{state === "empty" ? "Empty" : "Running low"}</span>
      ) : null}
    </>
  );
}

/** A count that opens the requests behind it. */
function RequestCount({ user, href }) {
  if (!user.requestsInPeriod) return "0";
  return <Link href={href} title="Open these requests" className={FIGURE_LINK}>{NUMBER_FORMAT.format(user.requestsInPeriod)}</Link>;
}

function KeyCount({ user, href }) {
  if (!user.apiKeyCount) return "0";
  return <Link href={`${href}?tab=keys`} title="Open the API keys of this account" className={FIGURE_LINK}>{user.apiKeyCount}</Link>;
}

const lastSeen = (user) => (user.lastUsedAt ? getRelativeTime(user.lastUsedAt) : "Never");

/**
 * Accounts as a sortable table, and as stacked rows when there is no room.
 * Columns follow the width of the card, not the screen: the sidebar and the
 * page's maximum width leave the card much narrower than the viewport.
 */
export default function AccountsTable({ users, currentUserId, busyId, selectedIds, onToggle, onToggleAll, sort, onSort, hrefFor, requestsHref, menuFor, onAdjust }) {
  const allSelected = users.length > 0 && users.every((user) => selectedIds.has(user.id));
  const head = (key, label, { numeric = false, className } = {}) => {
    const direction = sort.key === key ? sort.direction : null;
    return (
      <TableHead numeric={numeric} aria-sort={ariaSort(direction)} className={className}>
        <TableSortButton direction={direction} onClick={() => onSort(key)}>{label}</TableSortButton>
      </TableHead>
    );
  };

  return (
    <div className="@container">
      <Table containerClassName="hidden @min-[52rem]:block">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 pr-0">
              <Checkbox data-select-all checked={allSelected} onCheckedChange={onToggleAll} aria-label={allSelected ? "Deselect all accounts" : "Select all accounts shown"} />
            </TableHead>
            {head("name", "Account")}
            {head("balance", "Balance", { numeric: true })}
            {head("spend", "Spend", { numeric: true })}
            {head("requests", "Requests", { numeric: true })}
            {head("tokens", "Tokens", { numeric: true, className: "@max-[64rem]:hidden" })}
            <TableHead className="@max-[80rem]:hidden">Top model</TableHead>
            <TableHead numeric className="@max-[64rem]:hidden">Keys</TableHead>
            {head("active", "Last request")}
            {head("joined", "Joined", { className: "@max-[69rem]:hidden" })}
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id} data-state={selectedIds.has(user.id) ? "selected" : undefined} className={cn(busyId === user.id && "opacity-60")}>
              <TableCell className="w-10 pr-0">
                <Checkbox checked={selectedIds.has(user.id)} onCheckedChange={() => onToggle(user.id)} aria-label={`Select ${user.username}`} />
              </TableCell>
              <TableCell className="w-full min-w-48 max-w-0"><Identity user={user} href={hrefFor(user)} isCurrent={user.id === currentUserId} /></TableCell>
              <TableCell numeric><Balance user={user} /></TableCell>
              <TableCell numeric>{COST_FORMAT.format(user.costInPeriod || 0)}</TableCell>
              <TableCell numeric><RequestCount user={user} href={requestsHref(user.id)} /></TableCell>
              <TableCell numeric className="@max-[64rem]:hidden">{COMPACT_FORMAT.format(user.tokensInPeriod || 0)}</TableCell>
              <TableCell className="max-w-[11rem] @max-[80rem]:hidden">
                {user.topModel ? (
                  <>
                    <span className="block truncate" title={user.topModel}>{user.topModel}</span>
                    <span className="block text-xs text-muted-foreground">
                      {`${Math.round((user.topModelRequests / Math.max(1, user.requestsInPeriod)) * 100)}% of ${user.modelCount} ${user.modelCount === 1 ? "model" : "models"}`}
                    </span>
                  </>
                ) : <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell numeric className="@max-[64rem]:hidden">
                <KeyCount user={user} href={hrefFor(user)} />
                {user.apiKeyCount !== user.activeApiKeyCount ? <span className="block text-xs text-muted-foreground">{`${user.activeApiKeyCount} active`}</span> : null}
              </TableCell>
              <TableCell title={formatDateTime(user.lastUsedAt)}>{lastSeen(user)}</TableCell>
              <TableCell className="@max-[69rem]:hidden">{formatDate(user.createdAt)}</TableCell>
              <TableCell className="text-right">
                <span className="inline-flex items-center gap-1">
                  <Button variant="outline" size="sm" disabled={busyId === user.id} onClick={() => onAdjust(user)} aria-label={`Adjust balance of ${user.username}`} title="Adjust balance">
                    Adjust
                  </Button>
                  <ActionMenu items={menuFor(user)} label={`Actions for ${user.username}`} />
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-border px-4 text-sm font-medium sm:px-6 @min-[52rem]:hidden">
        <Checkbox data-select-all checked={allSelected} onCheckedChange={onToggleAll} className="size-5" />
        <span>{allSelected ? "Deselect all accounts" : "Select all accounts shown"}</span>
      </label>
      <ul className="divide-y divide-border @min-[52rem]:hidden">
        {users.map((user) => (
          <li key={user.id} className={cn("flex flex-col gap-3 px-4 py-4 sm:px-6", selectedIds.has(user.id) && "bg-accent", busyId === user.id && "opacity-60")}>
            <div className="flex items-start gap-3">
              <Checkbox checked={selectedIds.has(user.id)} onCheckedChange={() => onToggle(user.id)} aria-label={`Select ${user.username}`} className="mt-1.5 size-5" />
              <div className="min-w-0 flex-1">
                <Identity user={user} href={hrefFor(user)} isCurrent={user.id === currentUserId} />
              </div>
              <ActionMenu items={menuFor(user)} label={`Actions for ${user.username}`} />
            </div>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Balance</dt>
                <dd className="mt-0.5"><Balance user={user} /></dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Spend</dt>
                <dd className="mt-0.5">{COST_FORMAT.format(user.costInPeriod || 0)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Requests</dt>
                <dd className="mt-0.5"><RequestCount user={user} href={requestsHref(user.id)} /></dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Keys</dt>
                <dd className="mt-0.5"><KeyCount user={user} href={hrefFor(user)} /></dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Last request</dt>
                <dd className="mt-0.5">{lastSeen(user)}</dd>
              </div>
            </dl>
            <Button variant="outline" className="self-start" disabled={busyId === user.id} onClick={() => onAdjust(user)} aria-label={`Adjust balance of ${user.username}`}>
              Adjust balance
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

AccountsTable.propTypes = {
  users: PropTypes.array.isRequired,
  currentUserId: PropTypes.string,
  busyId: PropTypes.string,
  selectedIds: PropTypes.instanceOf(Set).isRequired,
  onToggle: PropTypes.func.isRequired,
  onToggleAll: PropTypes.func.isRequired,
  sort: PropTypes.shape({ key: PropTypes.string, direction: PropTypes.string }).isRequired,
  onSort: PropTypes.func.isRequired,
  hrefFor: PropTypes.func.isRequired,
  requestsHref: PropTypes.func.isRequired,
  menuFor: PropTypes.func.isRequired,
  onAdjust: PropTypes.func.isRequired,
};
