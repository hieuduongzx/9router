"use client";

import { cn } from "@/shared/utils/cn";
import { USAGE_PERIODS } from "@/shared/constants/usagePeriods";
import { Icon } from "@/shared/components/ui/icon";

/** Native-select time-range picker, same height as the default button. */
export default function PeriodDropdown({ value, onChange, disabled = false, className, options = USAGE_PERIODS }) {
  return (
    <div className={cn("relative inline-flex shrink-0", className)}>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-8 appearance-none rounded-md border border-input bg-control shadow-lift max-md:h-9 pl-3 pr-8 text-sm font-medium leading-4 text-foreground outline-none transition-colors hover:border-foreground/30",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35",
          "disabled:cursor-not-allowed disabled:opacity-50"
        )}
        aria-label="Time range"
      >
        {options.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-[16px] text-muted-foreground" />
    </div>
  );
}
