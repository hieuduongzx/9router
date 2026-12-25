"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";

import { cn } from "@/shared/utils/cn";

const SIZES = {
  sm: {
    root: "h-4 w-7",
    thumb: "size-3 data-[state=checked]:translate-x-3",
  },
  md: {
    root: "h-5 w-9",
    thumb: "size-4 data-[state=checked]:translate-x-4",
  },
  lg: {
    root: "h-6 w-11",
    thumb: "size-5 data-[state=checked]:translate-x-5",
  },
};

function Switch({ className, size = "md", ...props }) {
  const dimensions = SIZES[size] || SIZES.md;
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "touch-target peer inline-flex shrink-0 cursor-pointer items-center rounded-[5px] border-0 p-0.5 outline-none transition-colors",
        "data-[state=checked]:bg-live data-[state=unchecked]:bg-[color-mix(in_oklab,var(--muted-foreground)_45%,var(--card))]",
        "focus-visible:ring-[3px] focus-visible:ring-ring/60",
        "disabled:cursor-not-allowed disabled:opacity-50",
        dimensions.root,
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-[3px] bg-white shadow-lift ring-0 transition-transform duration-200 ease-snappy",
          "data-[state=unchecked]:translate-x-0",
          "dark:data-[state=checked]:bg-live-foreground",
          dimensions.thumb,
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
