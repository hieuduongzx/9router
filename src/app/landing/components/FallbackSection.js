/**
 * One call on a route with three providers. The drawing is the explanation, so
 * its words live in real text around it and in the SVG title.
 */
const STOPS = [
  { y: 60, name: "First provider", state: "Rate limited", tone: "var(--denom-coral)" },
  { y: 150, name: "Second provider", state: "Answers the call", tone: "var(--denom-yellow)" },
  { y: 240, name: "Third provider", state: "Not needed", tone: "var(--field-raised)" },
];

export default function FallbackSection() {
  return (
    <section id="fallback" className="on-field scroll-mt-0 bg-field text-field-foreground">
      <div className="mx-auto grid w-full max-w-[1280px] items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1fr_1.35fr]">
        <div>
          <h2 className="font-display max-w-[15ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.05]">Busy line? The call moves on.</h2>
          <p className="mt-5 max-w-[46ch] text-pretty text-lg text-field-muted">
            A model name here is a route, not one upstream. When a provider is down or rate limited, the gateway tries the next one on the route inside the same request.
          </p>
        </div>
        {/* The drawing's labels are too small to read on a phone, so it becomes a list. */}
        <ol className="grid gap-5 sm:hidden">
          {STOPS.map((stop) => (
            <li key={stop.name} className="flex items-center gap-4">
              <span aria-hidden className="size-5 shrink-0 rounded-full" style={{ backgroundColor: stop.tone }} />
              <span>
                <span className="block text-lg font-bold leading-tight">{stop.name}</span>
                <span className="text-field-muted">{stop.state}</span>
              </span>
            </li>
          ))}
        </ol>
        <svg viewBox="0 0 640 300" role="img" aria-labelledby="fallback-title" className="h-auto w-full overflow-visible max-sm:hidden">
          <title id="fallback-title">Your call reaches a route. The first provider is rate limited, so the second one answers.</title>
          <g fill="none" strokeLinecap="round">
            <path d="M210 150 H262 C300 150 300 60 338 60 H400" stroke="var(--denom-coral)" strokeWidth="5" strokeDasharray="2 12" />
            <path d="M210 150 H262 C300 150 300 240 338 240 H400" stroke="var(--field-raised)" strokeWidth="5" />
            <path d="M210 150 H400" stroke="var(--denom-yellow)" strokeWidth="7" />
          </g>
          <rect x="0" y="100" width="210" height="100" rx="16" fill="white" />
          <text x="24" y="146" fill="var(--denom-ink)" fontSize="22" fontWeight="700">Your call</text>
          <text x="24" y="172" fill="var(--denom-ink)" fontSize="15">One key, one model name</text>
          {STOPS.map((stop) => (
            <g key={stop.name}>
              <circle cx="408" cy={stop.y} r="12" fill={stop.tone} />
              <text x="438" y={stop.y - 4} fill="white" fontSize="19" fontWeight="700">{stop.name}</text>
              <text x="438" y={stop.y + 19} fill="var(--field-muted)" fontSize="15">{stop.state}</text>
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
