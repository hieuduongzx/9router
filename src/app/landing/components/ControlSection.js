import PropTypes from "prop-types";

import { cn } from "@/shared/utils/cn";

/** A call on a route of three providers: the first refuses, the second answers. */
const STOPS = [
  { y: 34, name: "First provider", state: "Rate limited" },
  { y: 100, name: "Second provider", state: "Answers", answers: true },
  { y: 166, name: "Third provider", state: "Standing by" },
];

/** Example figures, and labelled as such: this page has no account to read from. */
const EXAMPLE_KEYS = [
  { name: "production", spent: 41.2, limit: 50 },
  { name: "ci-tests", spent: 1.35, limit: 10 },
  { name: "contractor-demo", spent: 5, limit: 5 },
];

function Half({ title, body, children, className }) {
  return (
    <div className={cn("flex flex-col px-5 py-14 sm:px-10 lg:px-16", className)}>
      <h2 className="font-headline text-xl leading-7">{title}</h2>
      <p className="mt-2 max-w-[46ch] text-pretty text-sm leading-[1.45rem] text-muted-foreground">{body}</p>
      <div className="mt-auto pt-10">{children}</div>
    </div>
  );
}
Half.propTypes = { title: PropTypes.string, body: PropTypes.string, children: PropTypes.node, className: PropTypes.string };

export default function ControlSection() {
  return (
    <section id="fallback" className="scroll-mt-14 border-b border-grid-line px-3 sm:px-6">
      <div className="mx-auto grid w-full max-w-[1080px] border-x border-grid-line md:grid-cols-2">
        <Half
          title="A provider fails. Your call doesn't."
          body="A model name here is a route. If one provider is down or rate limited, the gateway asks the next one inside the same request."
          className="max-md:border-b md:border-r"
        >
          <svg viewBox="0 0 400 200" role="img" aria-labelledby="fallback-title" className="h-auto w-full">
            <title id="fallback-title">Your call reaches a route. The first provider is rate limited, so the second one answers.</title>
            <g fill="none" strokeWidth="1.5">
              <path d="M96 100 H128 C156 100 156 34 184 34 H212" stroke="var(--destructive)" strokeDasharray="2 5" opacity="0.8" />
              <path d="M96 100 H128 C156 100 156 166 184 166 H212" stroke="var(--input)" />
              <path className="route-dash" d="M96 100 H212" stroke="var(--chip-requests)" strokeWidth="2" />
            </g>
            <rect x="0.75" y="78" width="95" height="44" rx="6" fill="var(--card)" stroke="var(--input)" />
            <text x="48" y="105" textAnchor="middle" fill="var(--foreground)" fontSize="13" fontWeight="560">Your call</text>
            {STOPS.map((stop) => (
              <g key={stop.name}>
                <rect x="212.75" y={stop.y - 25} width="186" height="50" rx="6" fill={stop.answers ? "var(--secondary)" : "var(--card)"} stroke={stop.answers ? "var(--chip-requests)" : "var(--border)"} />
                <text x="228" y={stop.y - 3} fill="var(--foreground)" fontSize="13" fontWeight="560">{stop.name}</text>
                <text x="228" y={stop.y + 14} fill={stop.y === 34 ? "var(--destructive)" : "var(--muted-foreground)"} fontSize="12">{stop.state}</text>
              </g>
            ))}
          </svg>
        </Half>
        <Half
          title="Each key has its own limit"
          body="Cap what a key can spend, choose the models it may call and set the day it ends. When one stops, the others keep working."
        >
          <ul className="grid gap-1.5">
            {EXAMPLE_KEYS.map((key) => {
              const used = key.spent / key.limit;
              const stopped = used >= 1;
              return (
                <li key={key.name} className="rounded-md border bg-card px-3.5 py-3">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-mono text-xs" data-i18n-skip="true">{key.name}</span>
                    <span className={stopped ? "text-destructive" : "tabular-nums text-muted-foreground"}>{stopped ? "Stopped" : `$${key.spent.toFixed(2)} / $${key.limit.toFixed(2)}`}</span>
                  </div>
                  <div aria-hidden className="mt-2.5 h-1 overflow-hidden rounded-full bg-secondary">
                    <div className={cn("h-full rounded-full", stopped ? "bg-destructive" : used > 0.8 ? "bg-forecast" : "bg-chip-cost")} style={{ width: `${used * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">Example keys.</p>
        </Half>
      </div>
    </section>
  );
}
