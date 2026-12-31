"use client";

import { Icon } from "./ui/icon";
import { cn } from "@/shared/utils/cn";

/**
 * Empty / zero state. Say what will appear here and give the one action that
 * makes it appear.
 */
export default function EmptyState({ icon, title, description, action, className, compact = false }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className,
      )}
    >
      {icon && !compact ? <Icon name={icon} aria-hidden strokeWidth={1.5} className="mb-1 size-7 text-chart-2" /> : null}
      {title ? <p className={cn("font-semibold text-foreground", compact ? "text-sm" : "text-base")}>{title}</p> : null}
      {description ? (
        <p className="max-w-[46ch] text-pretty text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className={compact ? "mt-1" : "mt-2"}>{action}</div> : null}
    </div>
  );
}
