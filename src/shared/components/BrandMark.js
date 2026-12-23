import { cn } from "@/shared/utils/cn";

/** Router2k mark: one line in, two lines out, cut from a solid tile. Takes the text colour. */
export default function BrandMark({ className }) {
  return (
    <svg viewBox="4 2 25 28" preserveAspectRatio="xMinYMid meet" aria-hidden className={cn("size-8", className)}>
      <path d="M8 2h11.2a4 4 0 0 1 2.83 1.17l5.8 5.8A4 4 0 0 1 29 11.8V26a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z" fill="currentColor" />
      <path
        d="M9 17h4.5c2 0 2.4-5 5-5H24M13.5 17c2 0 2.4 6 5 6H24"
        fill="none"
        stroke="var(--background)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
