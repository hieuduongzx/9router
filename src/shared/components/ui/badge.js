"use client";

import { cva } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";

import { cn } from "@/shared/utils/cn";

const badgeVariants = cva(
  cn(
    "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold",
    "transition-[color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring/50",
    "[&>svg]:pointer-events-none [&>svg]:size-3",
  ),
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "bg-destructive text-destructive-foreground [a&]:hover:bg-destructive/90",
        outline: "ring-1 ring-inset ring-input text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        // Tinted variants: readable at 11–12px on both grounds, unlike a solid
        // fill that has to fight the card behind it. Success stays neutral (its dot
        // is green): colour is for the rows that need attention.
        success: "bg-secondary text-foreground",
        warning: "bg-warning/13 text-warning",
        info: "bg-info/12 text-info",
        error: "bg-destructive/10 text-destructive",
      },
      size: {
        sm: "px-1.5 py-0 text-[11px]",
        default: "px-2 py-0.5 text-xs",
        lg: "px-3 py-1 text-[13px]",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Badge({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot : "span";
  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
