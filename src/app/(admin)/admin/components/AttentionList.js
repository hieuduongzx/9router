"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { formatExact } from "./overviewFormat";

const FIRST_ROWS = 6;

export default function AttentionList({ items, unchecked, connectedCount, accountCount }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, FIRST_ROWS);
  const partial = unchecked.length > 0 ? `Could not check ${unchecked.join(", ")}. Refresh to try again.` : "";

  if (items.length === 0) {
    return (
      <section aria-labelledby="attention" className="flex items-start gap-3">
        {partial ? <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0 text-warning" /> : <CircleCheck aria-hidden className="mt-1 size-5 shrink-0 text-success" />}
        <div>
          <h2 id="attention" className="text-lg font-semibold">{partial ? "Nothing found, but not everything was checked" : "Nothing needs your attention"}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {partial || `${formatExact(connectedCount)} ${connectedCount === 1 ? "connection is" : "connections are"} working and ${formatExact(accountCount)} active ${accountCount === 1 ? "account" : "accounts"} can send requests.`}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="attention" className="flex min-w-0 flex-col gap-3">
      <h2 id="attention" className="text-lg font-semibold">{items.length === 1 ? "1 thing needs attention" : `${items.length} things need attention`}</h2>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {shown.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              {item.tone === "error" ? <CircleAlert aria-label="Problem" className="mt-0.5 size-4 shrink-0 text-destructive" /> : <TriangleAlert aria-label="Warning" className="mt-0.5 size-4 shrink-0 text-warning" />}
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{item.title}</p>
                <p className="mt-0.5 break-words text-sm text-muted-foreground">{item.detail}</p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="ml-7 self-start max-sm:h-9 sm:ml-0 sm:self-center">
              <Link href={item.href}>{item.action}</Link>
            </Button>
          </li>
        ))}
        {items.length > FIRST_ROWS ? (
          <li className="px-3 py-2 sm:px-4">
            <Button variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)}>{expanded ? "Show fewer" : `Show ${items.length - FIRST_ROWS} more`}</Button>
          </li>
        ) : null}
      </ul>
      {partial ? <p className="text-sm text-muted-foreground">{partial}</p> : null}
    </section>
  );
}

AttentionList.propTypes = {
  items: PropTypes.array.isRequired,
  unchecked: PropTypes.array.isRequired,
  connectedCount: PropTypes.number,
  accountCount: PropTypes.number,
};
