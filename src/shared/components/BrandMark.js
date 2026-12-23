import { cn } from "@/shared/utils/cn";

/**
 * Router2k mark: a SIM-cut card with one line in and two lines out.
 * `tone="current"` prints it as a cut-out in the parent's text colour.
 */
export default function BrandMark({ className, tone = "yellow" }) {
  const card = tone === "current" ? "currentColor" : "var(--denom-yellow)";
  const line = tone === "current" ? "var(--mark-line, var(--field))" : "var(--denom-ink)";
  return (
    <svg viewBox="4 2 25 28" preserveAspectRatio="xMinYMid meet" aria-hidden className={cn("size-8", className)}>
      <path d="M8 2h11.2a4 4 0 0 1 2.83 1.17l5.8 5.8A4 4 0 0 1 29 11.8V26a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z" fill={card} />
      <path
        d="M9 17h4.5c2 0 2.4-5 5-5H24M13.5 17c2 0 2.4 6 5 6H24"
        fill="none"
        stroke={line}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
