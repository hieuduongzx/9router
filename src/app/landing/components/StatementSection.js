import Link from "next/link";

import PunchMeter from "@/shared/components/PunchMeter";
import { Button } from "@/shared/components/ui/button";

const CONTROLS = [
  ["Cap a key", "Give each key its own spend limit. It stops at the limit; your other keys keep working."],
  ["Set an end date", "A key for a demo or a contractor can expire by itself."],
  ["Limit the models", "Allow one key only the models that job needs."],
  ["Read every call", "Time, model, tokens and cost are listed for each request, by key."],
];

/** Example figures, and labelled as such: this page has no account to read from. */
const EXAMPLE_KEYS = [
  { name: "production", spent: 41.2, limit: 50 },
  { name: "ci-tests", spent: 1.35, limit: 10 },
  { name: "contractor-demo", spent: 5, limit: 5 },
];

export default function StatementSection() {
  return (
    <section className="mx-auto grid w-full max-w-[1280px] gap-12 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
      <div>
        <h2 className="font-display max-w-[16ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.05]">Spending stops where you say.</h2>
        <dl className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-2">
          {CONTROLS.map(([title, body]) => (
            <div key={title}>
              <dt className="text-lg font-bold tracking-[-0.01em]">{title}</dt>
              <dd className="mt-1 max-w-[38ch] text-pretty text-[15px] text-muted-foreground">{body}</dd>
            </div>
          ))}
        </dl>
      </div>
      <figure className="self-center rounded-xl bg-card p-6 sm:p-8">
        <ul className="grid gap-8">
          {EXAMPLE_KEYS.map((key) => {
            const used = key.spent / key.limit;
            return (
              <li key={key.name}>
                <div className="mb-3 flex items-baseline justify-between gap-4">
                  <span className="truncate font-bold">{key.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {used >= 1 ? "Limit reached" : `$${key.spent.toFixed(2)} of $${key.limit.toFixed(2)}`}
                  </span>
                </div>
                <PunchMeter used={used} cells={24} label={`${key.name} spend`} />
              </li>
            );
          })}
        </ul>
        <figcaption className="mt-8 border-t pt-4 text-sm text-muted-foreground">Example keys. Each hole is one part of the limit, punched as it is spent.</figcaption>
      </figure>
    </section>
  );
}

export function ClosingSection() {
  return (
    <section className="bg-denom-yellow text-denom-ink">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col items-start gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:flex-row lg:items-end lg:justify-between">
        <h2 className="font-denom max-w-[13ch] text-[clamp(2.5rem,6vw,4.75rem)]">Your first key takes a minute.</h2>
        <Button asChild size="lg" className="bg-denom-ink text-white hover:bg-field-sunken dark:bg-denom-ink dark:hover:bg-field-sunken">
          <Link href="/login?mode=register">Create an account</Link>
        </Button>
      </div>
    </section>
  );
}
