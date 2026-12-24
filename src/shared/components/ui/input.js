"use client";

import { cn } from "@/shared/utils/cn";

function Input({ className, type, ...props }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // 16px on mobile: anything smaller makes iOS Safari zoom the viewport on focus.
        "flex h-8 w-full min-w-0 rounded-md border border-input bg-control max-md:h-9 px-3 py-1 text-[16px] shadow-lift outline-none transition-[border-color,box-shadow] md:text-sm",
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        "placeholder:text-muted-foreground hover:border-foreground/35",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
