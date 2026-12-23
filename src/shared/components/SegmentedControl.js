"use client";

import { cn } from "@/shared/utils/cn";
import { Icon } from "@/shared/components/ui/icon";

const SIZES = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-8 px-3 text-[13px]",
  lg: "h-9 px-4 text-sm",
};

/** A short, mutually exclusive choice (2 to 5 options). Longer lists use a select. */
export default function SegmentedControl({ options = [], value, onChange, size = "md", className, ariaLabel }) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md bg-secondary p-0.5", className)}
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-sm font-semibold outline-none transition-colors duration-150",
              "focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
              SIZES[size] || SIZES.md,
              active ? "bg-background text-foreground dark:bg-input" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.icon ? <Icon name={option.icon} className="size-3.5" /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
