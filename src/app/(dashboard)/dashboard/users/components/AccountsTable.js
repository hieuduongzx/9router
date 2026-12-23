"use client";

import Link from "next/link";
import PropTypes from "prop-types";

import Badge from "@/shared/components/Badge";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, ariaSort } from "@/shared/components/ui/table";
import { getRelativeTime } from "@/shared/utils";
import { cn } from "@/shared/utils/cn";
import ActionMenu from "./ActionMenu";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, balanceState, formatCredit, formatDate, formatDateTime } from "./userFormat";
import { Checkbox } from "@/shared/components/ui/checkbox";


function Identity({ user, href, isCurrent }) {
  return (
    <span className="block min-w-0">
      <span className="flex min-w-0 items-center gap-2">
        <Link href={href} className="truncate rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60">
          {user.username}
        </Link>
        {isCurrent ? <Badge size="sm" variant="outline">You</Badge> : null}
        {user.mustChangePassword ? <Badge size="sm" variant="warning">Temporary password</Badge> : null}
      </span>
      <span className="block truncate text-[13px] text-muted-foreground" title={user.email}>{user.email}</span>
    </span>
  );
}

function Status({ user }) {
  return user.isActive ? <Badge variant="success" dot>Active</Badge> : <Badge variant="error" dot>Suspended</Badge>;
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

const roleLabel = (user) => (user.role === "admin" ? "Administrator" : "User");
const lastSeen = (user) => (user.lastUsedAt ? getRelativeTime(user.lastUsedAt) : "Never");

/** Accounts as a sortable table, and as stacked rows below `lg`. */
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
    <>
      <Table containerClassName="hidden lg:block">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 pr-0">
              <Checkbox checked={allSelected} onCheckedChange={onToggleAll} aria-label={allSelected ? "Deselect all accounts" : "Select all accounts shown"} />
            </TableHead>
            {head("name", "Account")}
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            {head("balance", "Balance", { numeric: true })}
            {head("spend", "Spend", { numeric: true })}
            {head("requests", "Requests", { numeric: true })}
            {head("tokens", "Tokens", { numeric: true, className: "max-xl:hidden" })}
            <TableHead className="max-2xl:hidden">Top model</TableHead>
            <TableHead numeric className="max-xl:hidden">Keys</TableHead>
            {head("active", "Last request")}
            {head("joined", "Joined", { className: "max-2xl:hidden" })}
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id} data-state={selectedIds.has(user.id) ? "selected" : undefined} className={cn(busyId === user.id && "opacity-60")}>
              <TableCell className="w-10 pr-0">
                <Checkbox checked={selectedIds.has(user.id)} onCheckedChange={() => onToggle(user.id)} aria-label={`Select ${user.username}`} />
              </TableCell>
              <TableCell className="max-w-[16rem]"><Identity user={user} href={hrefFor(user)} isCurrent={user.id === currentUserId} /></TableCell>
              <TableCell>{roleLabel(user)}</TableCell>
              <TableCell><Status user={user} /></TableCell>
              <TableCell numeric><Balance user={user} /></TableCell>
              <TableCell numeric>{COST_FORMAT.format(user.costInPeriod || 0)}</TableCell>
              <TableCell numeric>
                {user.requestsInPeriod ? (
                  <Link href={requestsHref(user.id)} title="Open these requests in Activity" className="rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
                    {NUMBER_FORMAT.format(user.requestsInPeriod)}
                  </Link>
                ) : "0"}
              </TableCell>
              <TableCell numeric className="max-xl:hidden">{COMPACT_FORMAT.format(user.tokensInPeriod || 0)}</TableCell>
              <TableCell className="max-w-[14rem] max-2xl:hidden">
                {user.topModel ? (
                  <>
                    <span className="block truncate" title={user.topModel}>{user.topModel}</span>
                    <span className="block text-xs text-muted-foreground">
                      {`${Math.round((user.topModelRequests / Math.max(1, user.requestsInPeriod)) * 100)}% of ${user.modelCount} ${user.modelCount === 1 ? "model" : "models"}`}
                    </span>
                  </>
                ) : <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell numeric className="max-xl:hidden">
                {user.apiKeyCount}
                {user.apiKeyCount !== user.activeApiKeyCount ? <span className="block text-xs text-muted-foreground">{`${user.activeApiKeyCount} active`}</span> : null}
              </TableCell>
              <TableCell title={formatDateTime(user.lastUsedAt)}>{lastSeen(user)}</TableCell>
              <TableCell className="max-2xl:hidden">{formatDate(user.createdAt)}</TableCell>
              <TableCell className="text-right">
                <span className="inline-flex items-center gap-1">
                  <Button variant="outline" size="sm" disabled={busyId === user.id} onClick={() => onAdjust(user)} aria-label={`Adjust balance of ${user.username}`}>
                    Adjust balance
                  </Button>
                  <ActionMenu items={menuFor(user)} label={`Actions for ${user.username}`} />
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ul className="divide-y divide-border lg:hidden">
        {users.map((user) => (
          <li key={user.id} className={cn("flex flex-col gap-3 px-4 py-4 sm:px-6", busyId === user.id && "opacity-60")}>
            <div className="flex items-start gap-3">
              <Checkbox checked={selectedIds.has(user.id)} onCheckedChange={() => onToggle(user.id)} aria-label={`Select ${user.username}`} className="mt-0.5 size-5" />
              <div className="min-w-0 flex-1">
                <Identity user={user} href={hrefFor(user)} isCurrent={user.id === currentUserId} />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Status user={user} />
                  <span className="text-[13px] text-muted-foreground">{roleLabel(user)}</span>
                </div>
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
                <dd className="mt-0.5">{NUMBER_FORMAT.format(user.requestsInPeriod || 0)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Keys</dt>
                <dd className="mt-0.5">{user.apiKeyCount}</dd>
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
    </>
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
