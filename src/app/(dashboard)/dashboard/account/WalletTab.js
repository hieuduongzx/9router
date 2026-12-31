"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronDown, Coins, Hourglass, RefreshCw, TrendingUp } from "lucide-react";

import Button from "@/shared/components/Button";
import EmptyState from "@/shared/components/EmptyState";
import StatTile from "@/shared/components/StatTile";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Badge } from "@/shared/components/ui/badge";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { buildMonthSpend } from "@/shared/utils/monthSpend";
import { normalizeUsageChartPoints } from "@/shared/utils/usageChart";
import { notify } from "@/store/notificationStore";
import BalancePanel from "../components/BalancePanel";
import { DAY_MS, fetchJson, formatCents, formatDateTime, formatUsd } from "../components/format";
import TopUpPanel, { formatVnd } from "./TopUpPanel";

const PAGE_SIZE = 50;

const ENTRY_LABELS = {
  signup_bonus: "Signup credit",
  usage: "API usage",
  topup: "Top-up",
  deduction: "Deduction",
  set_balance: "Balance set",
};

const TOPUP_STATES = {
  waiting: { label: "Waiting for transfer", variant: "warning" },
  unpaid: { label: "Not paid", variant: "secondary" },
  failed: { label: "Failed", variant: "error" },
  cancelled: { label: "Cancelled", variant: "secondary" },
};

/** The server keeps a top-up pending for good; after a day we call it unpaid. */
function topupState(topup, now) {
  if (topup.status !== "pending") return topup.status;
  return now - new Date(topup.createdAt).getTime() < DAY_MS ? "waiting" : "unpaid";
}

/**
 * Payment details for a top-up created earlier. The create call returns these
 * once; this rebuilds them with the same VietQR address as `makeVietQrUrl` in
 * lib/payments/sepay.js, which can't be imported here (it needs node:crypto).
 */
function paymentFor(topup, sepay) {
  const query = [
    `amount=${encodeURIComponent(String(topup.amountVnd))}`,
    `addInfo=${encodeURIComponent(topup.invoiceNumber)}`,
    `accountName=${encodeURIComponent(sepay.accountName)}`,
  ].join("&");
  return {
    bankCode: sepay.bankCode,
    bankAccount: sepay.bankAccount,
    accountName: sepay.accountName,
    amountVnd: topup.amountVnd,
    transferContent: topup.invoiceNumber,
    qrUrl: `https://img.vietqr.io/image/${encodeURIComponent(sepay.bankCode)}-${encodeURIComponent(sepay.bankAccount)}-compact2.png?${query}`,
  };
}

function TopupRow({ topup, state, onPay }) {
  const meta = TOPUP_STATES[state] || TOPUP_STATES.unpaid;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 text-sm">
        <p className="font-semibold">
          {formatCents(topup.creditCents)} <span className="font-normal text-muted-foreground">({formatVnd(topup.amountVnd)})</span>
        </p>
        <p className="text-sm text-muted-foreground">
          <code className="font-mono" data-i18n-skip="true">{topup.invoiceNumber}</code>, {formatDateTime(topup.createdAt)}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Badge variant={meta.variant}>{meta.label}</Badge>
        {onPay ? <Button variant="outline" size="sm" onClick={onPay}>Show payment details</Button> : null}
      </div>
    </li>
  );
}
TopupRow.propTypes = { topup: PropTypes.object.isRequired, state: PropTypes.string.isRequired, onPay: PropTypes.func };

/** The first of this month as a date-input value, in local time. */
function monthStart() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Where the balance goes and how long it holds out. `month` comes from `buildMonthSpend`. */
function SpendStrip({ month, balanceCents, usageHref }) {
  const days = balanceCents > 0 && month.perDay > 0 ? Math.floor(balanceCents / 100 / month.perDay) : null;
  let left = "—";
  if (days > 365) left = "Over a year";
  else if (days >= 1) left = <>{days} <span>{days === 1 ? "day" : "days"}</span></>;
  else if (days === 0) left = "Under a day";
  return (
    <div className="tile-grid sm:grid-cols-3">
      <StatTile
        tint="orange"
        icon={<Coins aria-hidden className="size-4 shrink-0 text-chip-cost" />}
        label="Spent this month"
        value={formatUsd(month.spent)}
        sub="See the calls behind it"
        href={`${usageHref}?period=custom&startDate=${monthStart()}`}
      />
      <StatTile icon={<TrendingUp aria-hidden className="size-4 shrink-0 text-chart-4" />} label="Daily average" value={formatUsd(month.perDay)} sub="Over the last 7 full days" />
      <StatTile
        icon={<Hourglass aria-hidden className="size-4 shrink-0 text-icon-gold" />}
        label="Balance lasts"
        value={left}
        sub={days !== null ? "At that daily average" : balanceCents > 0 ? "No spend in the last week" : "There is no balance to spend"}
      />
    </div>
  );
}
SpendStrip.propTypes = { month: PropTypes.object.isRequired, balanceCents: PropTypes.number.isRequired, usageHref: PropTypes.string.isRequired };

const TEXT_LINK = "rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60";

export default function WalletTab({ isAdmin }) {
  const usageHref = useShellPath()("/dashboard/usage");
  const [month, setMonth] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState(null);

  const load = useCallback(async (signal) => {
    setBusy(true);
    try {
      const data = await fetchJson(`/api/account/wallet?limit=${PAGE_SIZE}`, { signal });
      setWallet({
        loadedAt: Date.now(),
        balanceCents: Number(data.balanceCents) || 0,
        entries: Array.isArray(data.entries) ? data.entries : [],
        topups: Array.isArray(data.topups) ? data.topups : [],
        sepay: data.sepay || { enabled: false },
        total: Number(data.total) || 0,
      });
      setError("");
      // The shell prints the balance too; this is the event it listens for.
      window.dispatchEvent(new CustomEvent("account-profile-updated"));
    } catch (reason) {
      if (reason?.name !== "AbortError") setError(reason.message);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  // What the balance is being spent on is a help, not the point of the page: it can fail quietly.
  useEffect(() => {
    const controller = new AbortController();
    fetchJson("/api/usage/chart?period=60d", { signal: controller.signal })
      .then((chart) => setMonth(buildMonthSpend(normalizeUsageChartPoints(chart))))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const loadMore = async () => {
    setBusy(true);
    try {
      const data = await fetchJson(`/api/account/wallet?limit=${PAGE_SIZE}&offset=${wallet.entries.length}`);
      setWallet((current) => {
        const known = new Set(current.entries.map((entry) => entry.id));
        return { ...current, entries: [...current.entries, ...(data.entries || []).filter((entry) => !known.has(entry.id))] };
      });
    } catch {
      notify.error("Older entries did not load. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const failure = error ? (
    <Alert variant="destructive">
      <AlertTitle>Your wallet did not load</AlertTitle>
      <AlertDescription>
        <p>{error}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => load()} loading={busy}>Try again</Button>
      </AlertDescription>
    </Alert>
  ) : null;

  if (!wallet) {
    return failure || (
      <div role="status" aria-label="Loading wallet" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)]">
        <Skeleton className="h-44 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-64 rounded-lg lg:col-span-2" />
      </div>
    );
  }

  const topupByInvoice = new Map(wallet.topups.map((topup) => [topup.invoiceNumber, topup]));
  const open = wallet.topups
    .filter((topup) => topup.status !== "paid")
    .map((topup) => ({ topup, state: topupState(topup, wallet.loadedAt) }));
  const waiting = open.filter((row) => row.state === "waiting");
  const closed = open.filter((row) => row.state !== "waiting");

  let note = "Each call is charged at the model's published rate, rounded up to a cent.";
  if (wallet.balanceCents <= 0) {
    note = isAdmin ? "Administrator keys keep working without a balance." : "Calls are refused until you add credit.";
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {failure}

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)] lg:items-start">
        <BalancePanel balanceCents={wallet.balanceCents} note={note} />
        <TopUpPanel sepay={wallet.sepay} payment={payment} onPaymentChange={setPayment} onSettled={load} isAdmin={isAdmin} />
      </div>

      {month ? <SpendStrip month={month} balanceCents={wallet.balanceCents} usageHref={usageHref} /> : null}

      {open.length ? (
        <section aria-labelledby="open-topups" className="rounded-lg border bg-card px-5 py-4 sm:px-6">
          <h2 id="open-topups" className="text-base font-semibold">Unfinished top-ups</h2>
          {waiting.length ? (
            <ul className="divide-y">
              {waiting.map(({ topup, state }) => (
                <TopupRow
                  key={topup.id}
                  topup={topup}
                  state={state}
                  onPay={wallet.sepay.enabled && payment?.transferContent !== topup.invoiceNumber
                    ? () => setPayment(paymentFor(topup, wallet.sepay))
                    : undefined}
                />
              ))}
            </ul>
          ) : null}
          {closed.length ? (
            <details className={cn("group", waiting.length && "border-t")}>
              <summary className="flex min-h-11 items-center rounded-sm text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
                <span>Older attempts</span>&nbsp;({closed.length})
                <ChevronDown aria-hidden className="ml-1 size-4 transition-transform duration-150 group-open:rotate-180" />
              </summary>
              <p className="text-sm text-muted-foreground">No credit was added for these. A late transfer is still credited if its message matches.</p>
              <ul className="divide-y">
                {closed.map(({ topup, state }) => <TopupRow key={topup.id} topup={topup} state={state} />)}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="wallet-history" className="overflow-hidden rounded-lg border bg-card">
        <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-4 sm:px-6">
          <div>
            <h2 id="wallet-history" className="text-base font-semibold">History</h2>
            <p className="text-sm text-muted-foreground"><span>Credit added or removed.</span> <Link href={usageHref} className={TEXT_LINK}>See what your calls cost</Link></p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => load()} disabled={busy} aria-label="Refresh" title="Refresh">
            <RefreshCw className={busy ? "animate-spin" : undefined} />
          </Button>
        </div>
        {wallet.entries.length ? (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>What</TableHead>
                  <TableHead className="max-sm:hidden">When</TableHead>
                  <TableHead numeric>Amount</TableHead>
                  <TableHead numeric className="max-sm:hidden">Balance after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wallet.entries.map((entry) => {
                  const label = ENTRY_LABELS[entry.type] || "Adjustment";
                  const topup = topupByInvoice.get(entry.meta?.invoiceNumber);
                  const detail = [entry.note !== label ? entry.note : null, topup ? formatVnd(topup.amountVnd) : null].filter(Boolean).join(", ");
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="max-w-80 whitespace-normal">
                        <span className="block font-semibold">{label}</span>
                        {detail ? <span className="block text-sm text-muted-foreground">{detail}</span> : null}
                        <span className="block text-sm text-muted-foreground sm:hidden">{formatDateTime(entry.createdAt)}</span>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-sm:hidden">{formatDateTime(entry.createdAt)}</TableCell>
                      <TableCell numeric className="font-semibold">
                        {entry.amountCents > 0 ? "+" : ""}
                        {formatCents(entry.amountCents)}
                      </TableCell>
                      <TableCell numeric className="max-sm:hidden">{formatCents(entry.balanceAfterCents)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {wallet.entries.length < wallet.total ? (
              <div className="border-t p-3 text-center">
                <Button variant="ghost" onClick={loadMore} loading={busy}>Show older entries</Button>
              </div>
            ) : null}
          </>
        ) : (
          <EmptyState icon="receipt_long" title="No history yet" description="Top-ups and adjustments by the administrator are listed here." className="pt-8" />
        )}
      </section>
    </div>
  );
}

WalletTab.propTypes = { isAdmin: PropTypes.bool.isRequired };
