"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";
import { formatCents } from "./format";

/** The account balance: label, figure, what it means, actions, then any facts. */
export default function BalancePanel({ balanceCents, note, children, actions, className }) {
  return (
    <section aria-labelledby="balance-label" className={cn("flex flex-col rounded-xl border bg-card p-5 sm:p-6", className)}>
      <h2 id="balance-label" className="text-sm font-medium text-muted-foreground">Balance</h2>
      <p className="font-display mt-2 truncate text-[2.75rem] leading-none sm:text-5xl">
        {balanceCents === null ? "—" : formatCents(balanceCents)}
      </p>
      {note ? <div className="mt-3 text-sm text-muted-foreground">{note}</div> : null}
      {actions ? <div className="mt-6 flex flex-wrap gap-2">{actions}</div> : null}
      {children ? <div className="mt-auto pt-8">{children}</div> : null}
    </section>
  );
}

BalancePanel.propTypes = {
  /** `null` when the wallet could not be read. */
  balanceCents: PropTypes.number,
  note: PropTypes.node,
  children: PropTypes.node,
  actions: PropTypes.node,
  className: PropTypes.string,
};
