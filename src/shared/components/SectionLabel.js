"use client";

import { cn } from "@/shared/utils/cn";

/** Section heading with an optional control on the right. */
export default function SectionLabel({ children, action, className }) {
  return (
    <div className={cn("mb-3 flex min-h-8 items-center justify-between gap-3", className)}>
      <h2 className="text-lg font-bold tracking-[-0.015em]">{children}</h2>
      {action}
    </div>
  );
}
