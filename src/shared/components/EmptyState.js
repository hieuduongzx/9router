"use client";

import { Icon } from "./ui/icon";
import { cn } from "@/shared/utils/cn";

/**
 * Empty / zero state. Say what will appear here and give the one action that
 * makes it appear. The blank card with its unpunched row is the shared drawing.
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
      {compact ? null : (
        <span
          aria-hidden
          className="mb-1 flex h-12 w-[4.75rem] flex-col justify-between rounded-sm bg-secondary p-2 text-muted-foreground"
        >
          {icon ? <Icon name={icon} className="size-4" /> : <span className="size-4" />}
          <span className="flex justify-between">
            {Array.from({ length: 8 }).map((_, index) => (
              <span key={index} className="size-1 rounded-full bg-card" />
            ))}
          </span>
        </span>
      )}
      {title ? <p className={cn("font-bold text-foreground", compact ? "text-sm" : "text-base")}>{title}</p> : null}
      {description ? (
        <p className="max-w-[46ch] text-pretty text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className={compact ? "mt-1" : "mt-2"}>{action}</div> : null}
    </div>
  );
}
