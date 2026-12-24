"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

import { cn } from "@/shared/utils/cn";

const buttonVariants = cva(
  cn(
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium outline-none",
    "transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-snappy active:translate-y-px",
    "disabled:pointer-events-none disabled:opacity-50",
    "focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background",
    "aria-invalid:border-destructive aria-invalid:ring-destructive/30",
    // Sizes are driven by the parent for any svg the caller drops in, so an
    // icon never has to carry its own size class.
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ),
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-lift hover:bg-[color-mix(in_oklab,var(--primary)_84%,var(--background))]",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-[color-mix(in_oklab,var(--destructive)_88%,black)] focus-visible:ring-destructive/40",
        outline:
          "border border-input bg-control text-foreground shadow-lift hover:border-foreground/30 hover:bg-muted",
        secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        success: "bg-success text-success-foreground hover:bg-[color-mix(in_oklab,var(--success)_88%,black)]",
      },
      size: {
        default: "h-8 px-3 max-md:h-9 has-[>svg]:px-2.5",
        xs: "h-6 gap-1.5 rounded-sm px-2 text-xs max-md:h-7 has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-7 gap-1.5 px-2.5 text-sm max-md:h-8 has-[>svg]:px-2.5",
        lg: "h-10 px-5 text-sm has-[>svg]:px-4",
        icon: "size-8 max-md:size-9",
        "icon-sm": "size-7 max-md:size-8",
        "icon-xs": "size-6 rounded-sm max-md:size-7",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
