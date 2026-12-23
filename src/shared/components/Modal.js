"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import Button from "./Button";
import { cn } from "@/shared/utils/cn";

const SIZES = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-xl",
  "2xl": "sm:max-w-2xl",
  "3xl": "sm:max-w-3xl",
  full: "sm:max-w-4xl",
};

/**
 * Legacy Modal API over the Radix dialog.
 *
 * The old implementation handled Escape and scroll-lock by hand but had no focus
 * trap, no `role="dialog"`, and no return-focus — a keyboard user could tab
 * behind an open modal. Radix supplies all of that; this wrapper only translates
 * the `isOpen`/`onClose`/`title`/`footer` prop shape used by ~40 call sites.
 *
 * `showTrafficLights` is accepted and ignored: the macOS dot row it drew was
 * decorative (two of the three dots were inert) and the dialog now has a single
 * real close affordance.
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  closeOnOverlay = true,
  showTrafficLights,
  className,
  bodyClassName,
  footerClassName,
}) {
  void showTrafficLights;

  return (
    <Dialog open={Boolean(isOpen)} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent
        className={cn(
          "flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0",
          SIZES[size] || SIZES.md,
          className,
        )}
        onInteractOutside={closeOnOverlay ? undefined : (event) => event.preventDefault()}
      >
        {title || description ? (
          <DialogHeader className="shrink-0 px-6 pb-4 pt-5 pr-14 text-left">
            <DialogTitle className={title ? undefined : "sr-only"}>
              {title || "Dialog"}
            </DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{title || "Dialog"}</DialogDescription>
            )}
          </DialogHeader>
        ) : (
          <>
            <DialogTitle className="sr-only">Dialog</DialogTitle>
            <DialogDescription className="sr-only">Dialog content</DialogDescription>
          </>
        )}

        <div
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-6 pt-1",
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer ? (
          <DialogFooter
            className={cn(
              "shrink-0 border-t px-6 py-4 sm:items-center sm:justify-end",
              footerClassName,
            )}
          >
            {footer}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm",
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "danger",
  loading = false,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelText}
          </Button>
          <Button variant={variant} onClick={onConfirm} loading={loading}>
            {confirmText}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{message}</p>
    </Modal>
  );
}
