"use client";

import { cn } from "@/shared/utils/cn";

/**
 * Loading placeholder. A card-sized one (`rounded-xl`) keeps the card's outline
 * and pulses faintly inside: a page of solid grey slabs is heavier than the
 * content it stands in for.
 */
function Skeleton({ className, ...props }) {
  const isCard = /(^|\s)rounded-xl(\s|$)/.test(className || "");
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse", isCard ? "border bg-muted" : "rounded-sm bg-secondary", className)}
      {...props}
    />
  );
}

export { Skeleton };
