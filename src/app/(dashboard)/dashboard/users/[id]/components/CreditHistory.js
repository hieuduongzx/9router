"use client";

import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatCredit, formatDateTime, formatSignedCredit, ledgerLabel } from "../../components/userFormat";

const TYPE_LABELS = { signup_bonus: "Sign-up credit", topup: "Top-up", deduction: "Deduction", set_balance: "Balance set" };
/** Notes the server writes itself ("Signup credit") only repeat the change column. */
const plain = (text) => String(text).toLowerCase().replace(/[^a-z]/g, "");
const typeLabel = (entry) => TYPE_LABELS[entry.type] || "Adjustment";

/** Balance changes made by people. Charges for requests are not listed one by one. */
export default function CreditHistory({ ledger, onAdjust }) {
  const entries = ledger?.entries || [];
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="text-base font-semibold">Credit history</h3>
          <p className="mt-0.5 max-w-[70ch] text-sm text-muted-foreground">Credit added, deducted or set. Charges for requests are under Requests.</p>
        </div>
        <Button variant="outline" className="self-start" onClick={onAdjust}>Adjust balance</Button>
      </div>
      {entries.length === 0 ? (
        <EmptyState compact title="No credit history" description="Credit you add or deduct is listed here with its note." />
      ) : (
        <>
          <Table containerClassName="hidden md:block">
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Note</TableHead>
                <TableHead numeric>Amount</TableHead>
                <TableHead numeric>Balance after</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(entry.createdAt)}</TableCell>
                  <TableCell>{typeLabel(entry)}</TableCell>
                  <TableCell className="text-muted-foreground">{entry.note && plain(entry.note) !== plain(typeLabel(entry)) ? ledgerLabel(entry) : "—"}</TableCell>
                  <TableCell numeric className="font-semibold">{formatSignedCredit(entry.amountCents)}</TableCell>
                  <TableCell numeric>{formatCredit(entry.balanceAfterCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ul className="divide-y divide-border md:hidden">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-semibold">{ledgerLabel(entry)}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{formatDateTime(entry.createdAt)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold">{formatSignedCredit(entry.amountCents)}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{formatCredit(entry.balanceAfterCents)}</p>
                </div>
              </li>
            ))}
          </ul>
          {ledger.total > entries.length ? (
            <p className="border-t border-border px-5 py-3 text-[13px] text-muted-foreground sm:px-6">{`Showing the ${entries.length} most recent of ${ledger.total} entries.`}</p>
          ) : null}
        </>
      )}
    </section>
  );
}

CreditHistory.propTypes = { ledger: PropTypes.shape({ entries: PropTypes.array, total: PropTypes.number }), onAdjust: PropTypes.func.isRequired };
