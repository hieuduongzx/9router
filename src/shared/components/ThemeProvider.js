"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import useThemeStore from "@/store/themeStore";

export function ThemeProvider({ children }) {
  const { initTheme } = useThemeStore();
  const pathname = usePathname();

  // Public pages are always dark, so moving in or out of the console can change it.
  useEffect(() => {
    initTheme();
  }, [initTheme, pathname]);

  return <>{children}</>;
}
