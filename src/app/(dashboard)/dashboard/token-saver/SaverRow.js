"use client";

import { ChevronRight, ExternalLink } from "lucide-react";

import { Toggle } from "@/shared/components";
import { cn } from "@/shared/utils/cn";
import { Skeleton } from "@/shared/components/ui/skeleton";

export function SaverSection({ title, description, children }) {
  return (
    <section aria-label={title}>
      <h2 className="text-base font-semibold">{title}</h2>
      {description ? <p className="mt-1 max-w-[65ch] text-[13px] text-muted-foreground">{description}</p> : null}
      <div className="mt-3 divide-y rounded-xl border bg-card px-5 sm:px-6">{children}</div>
    </section>
  );
}

export function Disclosure({ label, className, children }) {
  return (
    <details className={cn("group", className)}>
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-sm text-[13px] font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="-ml-0.5 size-4 text-muted-foreground transition-transform group-open:rotate-90" />
        <span>{label}</span>
      </summary>
      {children}
    </details>
  );
}

/**
 * One saver: what it does on the left, its switch on the right, its options below while it is on,
 * and the trade-off behind a disclosure.
 */
export default function SaverRow({ id, name, summary, checked, onChange, disabled, loading, status, facts = [], href, linkLabel, children }) {
  return (
    <div id={id} className="scroll-mt-20 pb-3 pt-5">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold">{name}</h3>
            {status}
          </div>
          <p className="mt-1 max-w-[65ch] text-[13px] text-muted-foreground">{summary}</p>
        </div>
        {loading
          ? <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
          : <Toggle checked={checked} onChange={onChange} disabled={disabled} ariaLabel={name} />}
      </div>
      <div className="mt-4 empty:hidden">{children}</div>
      {facts.length || href ? (
        <Disclosure label="How it works" className="mt-2">
          <dl className="mt-1 grid max-w-[65ch] gap-3 pl-5.5 text-[13px]">
            {facts.map((fact) => (
              <div key={fact.term}>
                <dt className="font-semibold">{fact.term}</dt>
                <dd className="mt-0.5 text-muted-foreground">{fact.text}</dd>
              </div>
            ))}
          </dl>
          {href ? (
            <a href={href} target="_blank" rel="noreferrer" className="ml-5.5 mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13px] underline underline-offset-4">
              <span>{linkLabel}</span>
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          ) : null}
        </Disclosure>
      ) : null}
    </div>
  );
}
