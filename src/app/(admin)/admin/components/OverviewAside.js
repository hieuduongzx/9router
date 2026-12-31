"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";

import AsideSection from "@/shared/components/AsideSection";
import { cn } from "@/shared/utils/cn";
import { summarizeProviderHealth } from "@/shared/utils/providerHealth";
import { providerLabel } from "@/shared/utils/providerLabel";
import { formatCurrency, formatExact } from "./overviewFormat";

const LOWEST_SHOWN = 4;

const STATES = {
  working: { label: "Working", tone: "bg-chart-success" },
  failing: { label: "Failing", tone: "bg-chart-error" },
  off: { label: "Turned off", tone: "bg-input" },
  unchecked: { label: "Not checked", tone: "bg-muted-foreground" },
};

function stateOf(connection) {
  const health = summarizeProviderHealth([connection]);
  if (health.disabled) return "off";
  if (health.errors) return "failing";
  return health.connected ? "working" : "unchecked";
}

/** One mark per provider connection, so a failing one stands out of the row. */
export function ConnectionsSection({ connections }) {
  if (!connections) return null;
  const marks = connections.map((connection) => ({ connection, state: stateOf(connection) }));
  const counts = Object.keys(STATES).map((state) => [state, marks.filter((mark) => mark.state === state).length]).filter(([, count]) => count > 0);
  return (
    <AsideSection
      title="Connections"
      href="/admin/providers"
      summary={connections.length ? <><span>{formatExact(connections.length)}</span> <span>to providers</span></> : "No provider is connected"}
    >
      {marks.length ? (
        <>
          <ul className="mt-4 flex flex-wrap gap-1">
            {marks.map(({ connection, state }) => {
              const name = [providerLabel(connection.provider), connection.name || connection.email].filter(Boolean).join(", ");
              return (
                <li key={connection.id}>
                  <Link
                    href={`/admin/providers/${encodeURIComponent(connection.provider)}`}
                    title={name}
                    aria-label={`${name}: ${STATES[state].label}`}
                    className={cn("block h-6 w-3 rounded-[2px] outline-none transition-opacity hover:opacity-70 focus-visible:ring-[3px] focus-visible:ring-ring/60", STATES[state].tone)}
                  />
                </li>
              );
            })}
          </ul>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {counts.map(([state, count]) => (
              <li key={state} className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-2 rounded-[2px]", STATES[state].tone)} />
                <span>{count}</span> <span>{STATES[state].label}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </AsideSection>
  );
}
ConnectionsSection.propTypes = { connections: PropTypes.array };

/** Credit customers have paid for and not used yet, and who runs out first. */
export function BalancesSection({ users }) {
  if (!users) return null;
  // Administrator keys work without a balance, so they would only skew the total.
  const customers = users.filter((user) => user.role !== "admin" && user.isActive);
  const held = customers.reduce((sum, user) => sum + Math.max(0, Number(user.creditCents) || 0), 0);
  const lowest = [...customers].sort((a, b) => (Number(a.creditCents) || 0) - (Number(b.creditCents) || 0)).slice(0, LOWEST_SHOWN);
  return (
    <AsideSection title="Customer balances" href="/admin/users" summary={<><span>{formatCurrency(held / 100)}</span> <span>not used yet</span></>}>
      {lowest.length ? (
        <>
          <p className="mt-4 text-xs text-muted-foreground">Lowest first</p>
          <ul className="mt-1 grid gap-0.5">
            {lowest.map((user) => {
              const cents = Number(user.creditCents) || 0;
              return (
                <li key={user.id}>
                  <Link href={`/admin/users/${user.id}`} className="group -mx-1.5 flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60">
                    <span className="min-w-0 flex-1 truncate" data-i18n-skip="true">{user.username}</span>
                    <span className={cn("shrink-0 tabular-nums", cents <= 0 ? "text-destructive" : "text-muted-foreground")}>{formatCurrency(cents / 100)}</span>
                    <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : <p className="mt-3 text-sm text-muted-foreground">No customer accounts yet.</p>}
    </AsideSection>
  );
}
BalancesSection.propTypes = { users: PropTypes.array };
