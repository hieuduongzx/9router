import { cn } from "@/shared/utils/cn";

/** Small status buttons on the right of the top bar. */
export const PILL = cn(
  "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 text-sm font-medium text-foreground outline-none max-md:h-8",
  "transition-colors duration-150 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60 data-[state=open]:bg-muted",
  "[&_svg]:size-3.5 [&_svg]:shrink-0",
);
