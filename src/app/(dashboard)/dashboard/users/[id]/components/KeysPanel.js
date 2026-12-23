"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Check, Copy, Eye, EyeOff } from "lucide-react";

import Badge from "@/shared/components/Badge";
import EmptyState from "@/shared/components/EmptyState";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { getRelativeTime } from "@/shared/utils";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, formatDate, formatDateTime, maskKey } from "../../components/userFormat";

/** `/api/usage/keys` has no windows shorter than a day. */
const TOO_SHORT = new Set(["1h", "6h"]);

/**
 * The account's keys. Figures come from `/api/usage/keys`, which matches usage on the
 * whole key: the ones in the details response are matched on a prefix every key shares.
 */
export default function KeysPanel({ apiKeys, period, loading }) {
  const [usage, setUsage] = useState({ period: "", byKey: null });
  const [visible, setVisible] = useState(() => new Set());
  const { copied, copy } = useCopyToClipboard();
  const effectivePeriod = TOO_SHORT.has(period) ? "24h" : period;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/usage/keys?period=${effectivePeriod}&scope=system`, { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("unavailable"))))
      .then((body) => setUsage({ period: effectivePeriod, byKey: new Map((body.keys || []).map((row) => [row.keyId, row])) }))
      .catch(() => {
        if (!controller.signal.aborted) setUsage({ period: effectivePeriod, byKey: null });
      });
    return () => controller.abort();
  }, [effectivePeriod]);

  const toggle = (id) =>
    setVisible((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  if (!loading && apiKeys.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card">
        <EmptyState compact title="No API keys" description="This account can't send requests until it creates a key." />
      </section>
    );
  }

  const figures = (key) => (usage.period === effectivePeriod ? usage.byKey?.get(key.id) : null);
  const failed = usage.period === effectivePeriod && !usage.byKey;
  const active = apiKeys.filter((key) => key.isActive).length;

  const secret = (key, name) => {
    const shown = visible.has(key.id);
    return (
      <span className="flex min-w-0 items-center gap-1">
        <code className="min-w-0 break-all font-mono text-[13px] text-muted-foreground">{shown ? key.key : maskKey(key.key)}</code>
        <Button variant="ghost" size="icon" onClick={() => toggle(key.id)} aria-pressed={shown} aria-label={shown ? `Hide ${name}` : `Show ${name}`} title={shown ? "Hide key" : "Show key"}>
          {shown ? <EyeOff /> : <Eye />}
        </Button>
        <Button variant="ghost" size="icon" onClick={() => copy(key.key, key.id)} aria-label={`Copy ${name}`} title="Copy key">
          {copied === key.id ? <Check /> : <Copy />}
        </Button>
      </span>
    );
  };
  const status = (key) => <Badge variant={key.isActive ? "success" : "default"} dot>{key.isActive ? "Active" : "Disabled"}</Badge>;
  const number = (row, read, format) => (row ? format(read(row)) : <span className="text-muted-foreground">—</span>);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h3 className="text-base font-semibold">{`${active} of ${apiKeys.length} keys active`}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {failed
            ? "Usage per key could not be loaded."
            : `${getUsagePeriodLabel(effectivePeriod)}${TOO_SHORT.has(period) ? ". Per-key usage is not available for shorter periods." : ""}`}
        </p>
      </div>
      <Table containerClassName="hidden md:block">
        <TableHeader>
          <TableRow>
            <TableHead>Key</TableHead>
            <TableHead>Status</TableHead>
            <TableHead numeric>Requests</TableHead>
            <TableHead numeric>Tokens</TableHead>
            <TableHead numeric>Spend</TableHead>
            <TableHead>Last used</TableHead>
            <TableHead>Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {apiKeys.map((key) => {
            const name = key.name || "Unnamed key";
            const row = figures(key);
            return (
              <TableRow key={key.id}>
                <TableCell>
                  <span className="block font-semibold">{name}</span>
                  {secret(key, name)}
                </TableCell>
                <TableCell>{status(key)}</TableCell>
                <TableCell numeric>{number(row, (item) => item.requests, NUMBER_FORMAT.format)}</TableCell>
                <TableCell numeric>{number(row, (item) => item.promptTokens + item.completionTokens, COMPACT_FORMAT.format)}</TableCell>
                <TableCell numeric>{number(row, (item) => item.cost, COST_FORMAT.format)}</TableCell>
                <TableCell title={formatDateTime(row?.lastUsed)}>{row?.lastUsed ? getRelativeTime(row.lastUsed) : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell title={formatDateTime(key.createdAt)}>{formatDate(key.createdAt)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <ul className="divide-y divide-border md:hidden">
        {apiKeys.map((key) => {
          const name = key.name || "Unnamed key";
          const row = figures(key);
          return (
            <li key={key.id} className="flex flex-col gap-2 px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate font-semibold">{name}</span>
                {status(key)}
              </div>
              {secret(key, name)}
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-muted-foreground">Requests</dt><dd className="mt-0.5">{number(row, (item) => item.requests, NUMBER_FORMAT.format)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Tokens</dt><dd className="mt-0.5">{number(row, (item) => item.promptTokens + item.completionTokens, COMPACT_FORMAT.format)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Spend</dt><dd className="mt-0.5">{number(row, (item) => item.cost, COST_FORMAT.format)}</dd></div>
              </dl>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

KeysPanel.propTypes = { apiKeys: PropTypes.array.isRequired, period: PropTypes.string.isRequired, loading: PropTypes.bool };
