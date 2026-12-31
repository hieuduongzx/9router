"use client";

import PropTypes from "prop-types";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Ellipsis, FlaskConical, LoaderCircle, Network, Pencil, RotateCcw, Trash2, Zap } from "lucide-react";
import { Badge, Toggle } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { formatCompact, formatMoney } from "@/shared/components/usageFormat";
import { getRelativeTime } from "@/shared/utils";
import { cn } from "@/shared/utils/cn";
import { authTypeLabel, connectionName, connectionSubtitle, describeError, getActiveLocks, getConnectionState } from "../connectionHealth";
import { describeProxy } from "./connectionProxy";
import { formatRemaining } from "./formatRemaining";

const NO_PROXY = "none";

function Facts({ connection, isOAuth, proxy, autoPingSummary }) {
  const facts = [authTypeLabel(connection, isOAuth), connectionSubtitle(connection)];
  if (connection.globalPriority) facts.push(`Global priority ${connection.globalPriority}`);
  if (proxy) facts.push(`Proxy: ${[proxy.label, proxy.host].filter(Boolean).join(", ")}`);
  if (proxy?.noProxy) facts.push(`Skips ${proxy.noProxy}`);
  if (autoPingSummary) facts.push(`Auto-ping: ${autoPingSummary}`);
  return (
    <p className={cn("text-sm break-words text-muted-foreground", proxy && !proxy.healthy && "text-warning")}>
      {facts.filter(Boolean).join(" · ")}
    </p>
  );
}

Facts.propTypes = {
  connection: PropTypes.object.isRequired,
  isOAuth: PropTypes.bool,
  proxy: PropTypes.object,
  autoPingSummary: PropTypes.string,
};

function Cooldowns({ locks, now }) {
  if (locks.length === 0) return null;
  const [next, ...others] = locks;
  return (
    <p className="text-sm text-warning">
      <span>{next.model === "__all" ? "Paused for every model" : `Paused for ${next.model}`}</span>{" "}
      <span className="tabular-nums">{formatRemaining(next.until, now)}</span>
      {others.length > 0 ? <span>{` and ${others.length} more`}</span> : null}
    </p>
  );
}

Cooldowns.propTypes = { locks: PropTypes.array.isRequired, now: PropTypes.number.isRequired };

const TEST_TEXT = { queued: "Waiting to be tested", testing: "Testing…", passed: "Test passed" };

function TestResult({ result }) {
  if (!result) return null;
  const failed = result.state === "failed";
  return (
    <p
      role="status"
      className={cn("text-sm break-words", failed ? "text-destructive" : result.state === "passed" ? "text-success" : "text-muted-foreground")}
    >
      {failed ? `Test failed: ${result.error}` : TEST_TEXT[result.state]}
    </p>
  );
}

TestResult.propTypes = { result: PropTypes.object };

/** What the connection carried in the last 7 days. */
function Used({ used, className }) {
  if (!used) return null;
  if (used.requests === 0) return <p className={cn("text-sm text-muted-foreground", className)}>Not used in 7 days</p>;
  return (
    <p className={cn("text-sm tabular-nums text-muted-foreground", className)} title={used.lastUsed ? `Last request ${getRelativeTime(used.lastUsed)}` : undefined}>
      <span className="font-medium text-foreground">{formatCompact(used.requests)}</span> <span>requests in 7 days</span>, <span>{formatMoney(used.cost)}</span>
    </p>
  );
}

Used.propTypes = { used: PropTypes.object, className: PropTypes.string };

/** One connection: its place in the order, who it is, how it is doing, and what you can do. */
export default function ConnectionRow({
  connection, index, count, now, isOAuth, proxyPools, selected, used, testResult, testsBusy, autoPing,
  onSelect, onMove, onToggle, onTest, onEdit, onDelete, onAssignProxy, onClearCooldown,
}) {
  const name = connectionName(connection, isOAuth);
  const state = getConnectionState(connection, now);
  const isOff = connection.isActive === false;
  const locks = isOff ? [] : getActiveLocks(connection, now);
  const proxy = describeProxy(connection, proxyPools);
  const showError = !isOff && connection.lastError && state.tone === "error";
  const testing = testResult?.state === "testing";

  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5" data-connection={connection.id}>
      {onSelect ? (
        <Checkbox className="mt-1" checked={selected} onCheckedChange={() => onSelect(connection.id)} aria-label={`Select ${name}`} />
      ) : null}

      <div className="hidden shrink-0 items-center gap-1 sm:flex">
        <span className="w-5 text-right text-sm tabular-nums text-muted-foreground">{index + 1}</span>
        {count > 1 ? (
          <span className="flex flex-col">
            <button
              type="button"
              className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:opacity-30"
              disabled={index === 0}
              onClick={() => onMove(index, index - 1)}
              aria-label={`Move ${name} up`}
            >
              <ChevronUp aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:opacity-30"
              disabled={index === count - 1}
              onClick={() => onMove(index, index + 1)}
              aria-label={`Move ${name} down`}
            >
              <ChevronDown aria-hidden className="size-4" />
            </button>
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("min-w-0 truncate font-medium", isOff && "text-muted-foreground")}>{name}</span>
          <Badge variant={state.variant} dot>{state.label}</Badge>
        </div>
        <Facts connection={connection} isOAuth={isOAuth} proxy={proxy} autoPingSummary={autoPing?.summary} />
        <Cooldowns locks={locks} now={now} />
        {showError ? (
          <p className="text-sm break-words text-destructive">
            <span>{connection.lastError || describeError(connection)}</span>
            {connection.lastErrorAt ? <span className="text-muted-foreground">{` · ${getRelativeTime(connection.lastErrorAt)}`}</span> : null}
          </p>
        ) : null}
        <TestResult result={testResult} />
        <Used used={used} className="sm:hidden" />
      </div>

      <Used used={used} className="hidden shrink-0 text-right leading-8 sm:block" />
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <Toggle size="sm" checked={!isOff} onChange={(next) => onToggle(connection.id, next)} ariaLabel={isOff ? `Turn ${name} on` : `Turn ${name} off`} />
        <Button type="button" variant="ghost" size="icon" className="hidden sm:inline-flex" onClick={() => onEdit(connection)} aria-label={`Edit ${name}`}>
          <Pencil />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={`More actions for ${name}`}>
              {testing ? <LoaderCircle className="animate-spin" /> : <Ellipsis />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onSelect={() => onEdit(connection)} className="sm:hidden"><Pencil />Edit</DropdownMenuItem>
            <DropdownMenuItem disabled={testing || testsBusy} onSelect={() => onTest(connection.id)}><FlaskConical />Test connection</DropdownMenuItem>
            {autoPing ? <DropdownMenuItem onSelect={() => autoPing.onConfigure(connection)}><Zap />Auto-ping…</DropdownMenuItem> : null}
            {locks.length > 0 ? (
              <DropdownMenuItem onSelect={() => onClearCooldown(locks.map((lock) => lock.model))}><RotateCcw />Clear cooldown</DropdownMenuItem>
            ) : null}
            {proxyPools.length > 0 ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger><Network />Proxy</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-w-[70vw]">
                  <DropdownMenuRadioGroup
                    value={proxy?.poolId || NO_PROXY}
                    onValueChange={(value) => onAssignProxy(connection.id, value === NO_PROXY ? null : value)}
                  >
                    <DropdownMenuRadioItem value={NO_PROXY}>No pool</DropdownMenuRadioItem>
                    {proxyPools.map((pool) => (
                      <DropdownMenuRadioItem key={pool.id} value={pool.id}>{pool.name}</DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
            {count > 1 ? (
              <>
                <DropdownMenuItem className="sm:hidden" disabled={index === 0} onSelect={() => onMove(index, index - 1)}><ArrowUp />Move up</DropdownMenuItem>
                <DropdownMenuItem className="sm:hidden" disabled={index === count - 1} onSelect={() => onMove(index, index + 1)}><ArrowDown />Move down</DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete([connection.id])}><Trash2 />Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

ConnectionRow.propTypes = {
  connection: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  count: PropTypes.number.isRequired,
  now: PropTypes.number.isRequired,
  isOAuth: PropTypes.bool,
  proxyPools: PropTypes.array.isRequired,
  selected: PropTypes.bool,
  used: PropTypes.shape({ requests: PropTypes.number, cost: PropTypes.number, lastUsed: PropTypes.string }),
  testResult: PropTypes.shape({ state: PropTypes.string, error: PropTypes.string }),
  testsBusy: PropTypes.bool,
  autoPing: PropTypes.shape({ summary: PropTypes.string, onConfigure: PropTypes.func }),
  onSelect: PropTypes.func,
  onMove: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onAssignProxy: PropTypes.func.isRequired,
  onClearCooldown: PropTypes.func.isRequired,
};
