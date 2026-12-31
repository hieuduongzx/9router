"use client";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./ui/sheet";
import { cn } from "@/shared/utils/cn";

const WIDTHS = {
  sm: "sm:max-w-[400px]",
  md: "sm:max-w-[520px]",
  lg: "sm:max-w-[640px]",
  xl: "sm:max-w-[840px]",
  full: "sm:max-w-full",
};

/**
 * Legacy Drawer API over the Radix-backed sheet — same focus trap and aria
 * wiring as the dialog, which the hand-rolled panel did not have.
 */
export default function Drawer({
  isOpen,
  onClose,
  title,
  headerActions,
  children,
  width = "md",
  className,
}) {
  return (
    <Sheet open={Boolean(isOpen)} onOpenChange={(open) => !open && onClose?.()}>
      <SheetContent
        side="right"
        className={cn("w-full gap-0 overflow-hidden p-0", WIDTHS[width] || WIDTHS.md, className)}
      >

        <SheetHeader className="shrink-0 flex-row items-center justify-between gap-3 px-5 pr-12 sm:px-6 sm:pr-12">
          <SheetDescription className="sr-only">{title || "Side panel"}</SheetDescription>
          <SheetTitle className={title ? "truncate text-base" : "sr-only"}>
            {title || "Panel"}
          </SheetTitle>
          {headerActions ? (
            <div className="flex shrink-0 items-center gap-1.5">{headerActions}</div>
          ) : null}
        </SheetHeader>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-5 sm:p-6">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
