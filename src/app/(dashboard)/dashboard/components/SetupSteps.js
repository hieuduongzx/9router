"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowLeft, ArrowRight, Check, ChevronRight } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";

const ACTION = "inline-flex items-center gap-1.5 self-start rounded-sm text-sm font-medium outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-white/80 [&_svg]:size-3.5";

/**
 * What is left before the account is set up, one card at a time.
 * `steps`: [{ id, title, body, done, optional, action, href | onSelect }]
 */
export default function SetupSteps({ steps, onDismiss }) {
  const firstOpen = Math.max(0, steps.findIndex((step) => !step.done));
  const [picked, setPicked] = useState(null);
  const index = picked ?? firstOpen;
  const step = steps[index];
  const required = steps.filter((entry) => !entry.optional);
  const optional = steps.filter((entry) => entry.optional);
  const count = (list) => list.filter((entry) => entry.done).length;

  return (
    <section aria-labelledby="setup" className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="setup" className="text-sm font-semibold">Get started</h2>
          <p className="text-sm text-muted-foreground">
            {`${count(required)} of ${required.length} required, ${count(optional)} of ${optional.length} optional`}
          </p>
        </div>
        <div className="-mr-1.5 flex text-muted-foreground">
          <Button variant="ghost" size="icon-xs" onClick={() => setPicked(index - 1)} disabled={index === 0} aria-label="Previous step"><ArrowLeft /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setPicked(index + 1)} disabled={index === steps.length - 1} aria-label="Next step"><ArrowRight /></Button>
        </div>
      </div>

      <div className="relative mt-3 pt-1.5">
        {index < steps.length - 1 ? <span aria-hidden className="absolute inset-x-2.5 top-0 h-6 rounded-lg bg-live-soft" /> : null}
        <div className="relative flex min-h-32 flex-col rounded-lg bg-live bg-linear-to-b from-white/12 to-transparent p-3.5 text-live-foreground shadow-lift">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            {step.done ? <Check aria-hidden className="size-4" /> : null}
            {step.title}
          </p>
          <p className="mb-6 mt-0.5 text-sm text-white/85">{step.body}</p>
          <div className="mt-auto">
            {step.done ? <span className="text-sm font-medium">Done</span> : step.href ? (
              <Link href={step.href} className={ACTION}><ChevronRight aria-hidden />{step.action}</Link>
            ) : (
              <button type="button" onClick={step.onSelect} className={ACTION}><ChevronRight aria-hidden />{step.action}</button>
            )}
          </div>
        </div>
      </div>

      <div aria-hidden className="mt-3 flex gap-1">
        {steps.map((entry, position) => (
          <span key={entry.id} className={cn("h-1 flex-1 rounded-full", entry.done ? "bg-live" : position === index ? "bg-live-soft" : "bg-secondary")} />
        ))}
      </div>
      <Button variant="outline" className="mt-3 w-full" onClick={onDismiss}>Dismiss</Button>
    </section>
  );
}

SetupSteps.propTypes = { steps: PropTypes.arrayOf(PropTypes.object).isRequired, onDismiss: PropTypes.func.isRequired };
