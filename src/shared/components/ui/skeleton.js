"use client";

import { cn } from "@/shared/utils/cn";

function Skeleton({ className, ...props }) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-sm bg-secondary", className)}
      {...props}
    />
  );
}

export { Skeleton };
