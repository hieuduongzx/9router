"use client";

import { usePathname } from "next/navigation";
import { Toaster as Sonner } from "sonner";

import { useTheme } from "@/shared/hooks/useTheme";
import { isConsolePath } from "@/store/themeStore";

/**
 * One toast surface for the whole app. Replaces the hand-rolled renderer that
 * was duplicated in both dashboard layouts; `notificationStore` forwards into
 * this, so existing `addNotification` call sites keep working.
 */
function Toaster(props) {
  const { theme } = useTheme();
  // Public pages are always dark, whatever the console theme is.
  const inConsole = isConsolePath(usePathname());

  return (
    <Sonner
      theme={inConsole ? theme : "dark"}
      className="toaster group"
      position="top-right"
      closeButton
      richColors={false}
      style={{
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "transparent",
        "--success-bg": "var(--popover)",
        "--success-text": "var(--success)",
        "--success-border": "var(--border)",
        "--error-bg": "var(--popover)",
        "--error-text": "var(--destructive)",
        "--error-border": "var(--border)",
        "--warning-bg": "var(--popover)",
        "--warning-text": "var(--warning)",
        "--warning-border": "var(--border)",
        "--info-bg": "var(--popover)",
        "--info-text": "var(--info)",
        "--info-border": "var(--border)",
        "--border-radius": "var(--radius-lg)",
      }}
      {...props}
    />
  );
}

export { Toaster };
