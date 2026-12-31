"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Check, Copy, Eye, EyeOff, Trash2 } from "lucide-react";

import Badge from "@/shared/components/Badge";
import EmptyState from "@/shared/components/EmptyState";
import Modal, { ConfirmModal } from "@/shared/components/Modal";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { getRelativeTime } from "@/shared/utils";
import { notify } from "@/store/notificationStore";
import { deleteAccountKey, setAccountKeyActive } from "../../components/accountApi";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, formatDate, formatDateTime, maskKey } from "../../components/userFormat";

/** `/api/usage/keys` has no windows shorter than a day. */
const TOO_SHORT = new Set(["1h", "6h"]);

/**
 * The account's keys. Figures come from `/api/usage/keys`, which matches usage on the
 * whole key: the ones in the details response are matched on a prefix every key shares.
 */
export default function KeysPanel({ userId, apiKeys, period, loading, onChanged }) {
  const [usage, setUsage] = useState({ period: "", byKey: null });
  const [visible, setVisible] = useState(() => new Set());
  const [asking, setAsking] = useState(null); // { action: "disable" | "delete", key, name }
  const [busyId, setBusyId] = useState("");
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

  const change = async (key, action) => {
    setBusyId(key.id);
    try {
      if (action === "delete") await deleteAccountKey(userId, key.id);
      else await setAccountKeyActive(userId, key.id, action === "enable");
      await onChanged();
      notify.success({ enable: "Key enabled", disable: "Key disabled", delete: "Key deleted" }[action]);
      setAsking(null);
    } catch (failure) {
      notify.error(failure.message);
    } finally {
      setBusyId("");
    }
  };

  if (!loading && apiKeys.length === 0) {
    return (
      <section className="rounded-lg border border-border bg-card">
        <EmptyState compact title="No API keys" description="This account can't send requests until its owner signs in and creates a key." />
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
        <code className="min-w-0 break-all font-mono text-sm text-muted-foreground">{shown ? key.key : maskKey(key.key)}</code>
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
  const actions = (key, name) => (
    <span className="inline-flex items-center gap-1">
      <Button variant="outline" size="sm" disabled={busyId === key.id} aria-label={key.isActive ? `Disable ${name}` : `Enable ${name}`} onClick={() => (key.isActive ? setAsking({ action: "disable", key, name }) : change(key, "enable"))}>
        {key.isActive ? "Disable" : "Enable"}
      </Button>
      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" disabled={busyId === key.id} aria-label={`Delete ${name}`} title="Delete key" onClick={() => setAsking({ action: "delete", key, name })}>
        <Trash2 />
      </Button>
    </span>
  );
  const closeDialog = () => !busyId && setAsking(null);
  const number = (row, read, format) => (row ? format(read(row)) : <span className="text-muted-foreground">—</span>);

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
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
            <TableHead className="@max-[56rem]:hidden">Created</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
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
                <TableCell className="@max-[56rem]:hidden" title={formatDateTime(key.createdAt)}>{formatDate(key.createdAt)}</TableCell>
                <TableCell className="text-right">{actions(key, name)}</TableCell>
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
              <div className="mt-1">{actions(key, name)}</div>
            </li>
          );
        })}
      </ul>
      {asking?.action === "disable" ? (
        <Modal
          isOpen
          onClose={closeDialog}
          title={`Disable ${asking.name}?`}
          size="sm"
          footer={
            <>
              <Button variant="outline" disabled={Boolean(busyId)} onClick={closeDialog}>Cancel</Button>
              <Button disabled={Boolean(busyId)} onClick={() => change(asking.key, "disable")}>Disable key</Button>
            </>
          }
        >
          <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
            <p>Apps using this key are refused at once. The other keys keep working.</p>
            <p className="font-semibold text-foreground">The owner of this account can turn the key back on.</p>
            <p>If the key leaked, delete it instead. A deleted key can&apos;t be turned back on by anyone.</p>
            <Button variant="outline" size="sm" className="text-destructive" disabled={Boolean(busyId)} onClick={() => setAsking({ ...asking, action: "delete" })}>
              <Trash2 />
              Delete key instead
            </Button>
          </div>
        </Modal>
      ) : null}
      {asking?.action === "delete" ? (
        <ConfirmModal
          isOpen
          onClose={closeDialog}
          onConfirm={() => change(asking.key, "delete")}
          title={`Delete ${asking.name}?`}
          message="Apps using this key are refused at once. Its past requests stay in the system totals but no longer count for this account. This can't be undone."
          confirmText="Delete key"
          loading={Boolean(busyId)}
        />
      ) : null}
    </section>
  );
}

KeysPanel.propTypes = { userId: PropTypes.string.isRequired, onChanged: PropTypes.func.isRequired, apiKeys: PropTypes.array.isRequired, period: PropTypes.string.isRequired, loading: PropTypes.bool };
