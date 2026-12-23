/**
 * One call on a route with three providers. The drawing is the explanation, so
 * its words live in real text around it and in the SVG title.
 */
const STOPS = [
  { y: 60, name: "First provider", state: "Rate limited" },
  { y: 150, name: "Second provider", state: "Answers the call", answers: true },
  { y: 240, name: "Third provider", state: "Not needed" },
];

export default function FallbackSection() {
  return (
    <section id="fallback" className="scroll-mt-0 border-t">
      <div className="mx-auto grid w-full max-w-[1200px] items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
        <div>
          <h2 className="font-display max-w-[17ch] text-[clamp(1.875rem,3.4vw,2.75rem)] leading-[1.08]">If a provider fails, the next one answers.</h2>
          <p className="mt-5 max-w-[46ch] text-pretty text-base text-muted-foreground">
            A model name here is a route, not one upstream. When a provider is down or rate limited, the gateway tries the next one on the route inside the same request.
          </p>
        </div>
        {/* The drawing's labels are too small to read on a phone, so it becomes a list. */}
        <ol className="grid gap-5 sm:hidden">
          {STOPS.map((stop) => (
            <li key={stop.name} className="flex items-center gap-4">
              <span aria-hidden className={stop.answers ? "size-3 shrink-0 rounded-full bg-foreground" : "size-3 shrink-0 rounded-full border-2 border-input"} />
              <span>
                <span className="block font-semibold leading-tight">{stop.name}</span>
                <span className="text-sm text-muted-foreground">{stop.state}</span>
              </span>
            </li>
          ))}
        </ol>
        <svg viewBox="0 0 640 300" role="img" aria-labelledby="fallback-title" className="h-auto w-full overflow-visible max-sm:hidden">
          <title id="fallback-title">Your call reaches a route. The first provider is rate limited, so the second one answers.</title>
          <g fill="none" strokeLinecap="round">
            <path d="M210 150 H262 C300 150 300 60 338 60 H400" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="2 7" />
            <path d="M210 150 H262 C300 150 300 240 338 240 H400" stroke="var(--input)" strokeWidth="2" />
            <path d="M210 150 H400" stroke="var(--foreground)" strokeWidth="3" />
          </g>
          <rect x="1" y="105" width="209" height="90" rx="12" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2" />
          <text x="22" y="146" fill="var(--foreground)" fontSize="19" fontWeight="600">Your call</text>
          <text x="22" y="170" fill="var(--muted-foreground)" fontSize="14">One key, one model name</text>
          {STOPS.map((stop) => (
            <g key={stop.name}>
              <circle cx="408" cy={stop.y} r="7" fill={stop.answers ? "var(--foreground)" : "var(--background)"} stroke={stop.answers ? "var(--foreground)" : "var(--muted-foreground)"} strokeWidth="2" />
              <text x="434" y={stop.y - 2} fill="var(--foreground)" fontSize="17" fontWeight={stop.answers ? 700 : 500}>{stop.name}</text>
              <text x="434" y={stop.y + 19} fill="var(--muted-foreground)" fontSize="14">{stop.state}</text>
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
