"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import PropTypes from "prop-types";

import { cn } from "@/shared/utils/cn";
import { useSidebarCollapsed } from "@/shared/hooks/useSidebarCollapsed";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../ui/sheet";
import Sidebar from "../Sidebar";
import Header from "../Header";

/** Routes that own their scrolling and layout: no page padding, no width cap. */
const FULL_BLEED_ROUTES = new Set([
  "/dashboard/basic-chat",
  "/admin/basic-chat",
  "/dashboard/console-log",
  "/admin/console-log",
]);

/** Matches the `lg` breakpoint where the desktop rail takes over from the drawer. */
const DESKTOP_QUERY = "(min-width: 1024px)";

export default function DashboardLayout({ children, variant = "user" }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const [sidebarCollapsed] = useSidebarCollapsed();
  const returnFocusRef = useRef(null);

  const fullBleed = FULL_BLEED_ROUTES.has(pathname);

  useEffect(() => {
    const preload = () => {
      import("@/shared/components/UsageStats").catch(() => {});
      import("@/app/(dashboard)/dashboard/usage/components/ProviderBarChart").catch(() => {});
      import("@/app/(dashboard)/dashboard/usage/components/TopModelsChart").catch(() => {});
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(preload, 2500);
    return () => clearTimeout(timer);
  }, []);

  // Widening past `lg` swaps the drawer for the rail; close the drawer so a
  // focus-trapped sheet isn't left open behind the desktop layout.
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event) => {
      if (event.matches) setSidebarOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="fixed inset-0 flex h-dvh w-full overflow-hidden bg-background">
      {/* Desktop rail */}
      <div className="hidden h-full lg:flex">
        <Suspense
          fallback={
            <div
              className={cn(
                "h-full shrink-0 border-r bg-sidebar",
                sidebarCollapsed ? "w-16" : "w-64",
              )}
            />
          }
        >
          <Sidebar variant={variant} />
        </Suspense>
      </div>

      {/* Mobile drawer: Radix Sheet = focus trap, Escape, scroll lock, return focus. */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-64 max-w-[85vw] gap-0 border-r-0 p-0 sm:max-w-[85vw] lg:hidden"
          // There is no Radix trigger (the menu button lives in Header), so
          // remember what had focus and return to it when the drawer closes.
          onOpenAutoFocus={() => {
            returnFocusRef.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            const target = returnFocusRef.current;
            if (target && target.isConnected && typeof target.focus === "function") {
              event.preventDefault();
              target.focus();
            }
          }}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">Dashboard pages and settings</SheetDescription>
          <Suspense fallback={null}>
            <Sidebar variant={variant} onClose={() => setSidebarOpen(false)} />
          </Suspense>
        </SheetContent>
      </Sheet>

      <main className="flex h-full min-w-0 flex-1 flex-col">
        <Header variant={variant} onMenuClick={() => setSidebarOpen(true)} />
        <div
          className={cn(
            "custom-scrollbar flex-1 overscroll-contain",
            fullBleed
              ? "flex flex-col overflow-hidden"
              : "overflow-y-auto p-4 sm:p-6 xl:p-8",
          )}
        >
          <div
            className={cn(
              fullBleed ? "flex h-full w-full flex-1 flex-col" : "mx-auto w-full max-w-[1440px]",
            )}
          >
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

DashboardLayout.propTypes = {
  variant: PropTypes.oneOf(["user", "admin"]),
};
