"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { formatExact } from "./overviewFormat";

const FIRST_ROWS = 4;

export default function AttentionList({ items, unchecked, connectedCount, accountCount }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, FIRST_ROWS);
  const partial = unchecked.length > 0 ? `Could not check ${unchecked.join(", ")}. Refresh to try again.` : "";

  if (items.length === 0) {
    return (
      <section aria-labelledby="attention" className="flex items-start gap-2.5 rounded-lg border bg-card p-4">
        {partial ? <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" /> : <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />}
        <div>
          <h2 id="attention" className="text-sm font-semibold">{partial ? "Nothing found, but not everything was checked" : "Nothing needs your attention"}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {partial || `${formatExact(connectedCount)} ${connectedCount === 1 ? "connection is" : "connections are"} working and ${formatExact(accountCount)} active ${accountCount === 1 ? "account" : "accounts"} can send requests.`}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="attention" className="min-w-0 overflow-hidden rounded-lg border bg-card">
      <h2 id="attention" className="border-b px-4 py-3 text-sm font-semibold">{items.length === 1 ? "1 thing needs attention" : `${items.length} things need attention`}</h2>
      <ul className="divide-y">
        {shown.map((item) => (
          <li key={item.id}>
            <Link href={item.href} className="group flex items-start gap-2.5 px-4 py-3 outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60">
              {item.tone === "error" ? <CircleAlert aria-label="Problem" className="mt-0.5 size-4 shrink-0 text-destructive" /> : <TriangleAlert aria-label="Warning" className="mt-0.5 size-4 shrink-0 text-warning" />}
              <span className="min-w-0 flex-1 text-sm">
                <span className="block break-words font-medium">{item.title}</span>
                <span className="mt-0.5 line-clamp-2 break-words text-muted-foreground" title={item.detail}>{item.detail}</span>
                <span className="mt-1.5 inline-flex items-center gap-1 font-medium">
                  {item.action}
                  <ChevronRight aria-hidden className="size-3.5 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > FIRST_ROWS ? (
        <div className="border-t p-1.5">
          <Button variant="ghost" size="sm" className="w-full" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)}>{expanded ? "Show fewer" : `Show ${items.length - FIRST_ROWS} more`}</Button>
        </div>
      ) : null}
      {partial ? <p className="border-t px-4 py-3 text-sm text-muted-foreground">{partial}</p> : null}
    </section>
  );
}

AttentionList.propTypes = {
  items: PropTypes.array.isRequired,
  unchecked: PropTypes.array.isRequired,
  connectedCount: PropTypes.number,
  accountCount: PropTypes.number,
};
