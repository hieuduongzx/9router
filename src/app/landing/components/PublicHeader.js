"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, Menu, Moon, Sun, X } from "lucide-react";

import { APP_CONFIG } from "@/shared/constants/config";
import { useTheme } from "@/shared/hooks/useTheme";
import { cn } from "@/shared/utils/cn";
import BrandMark from "@/shared/components/BrandMark";
import LanguageSwitcher from "@/shared/components/LanguageSwitcher";
import { Button } from "@/shared/components/ui/button";

const LINKS = [
  { href: "/models", label: "Rates" },
  { href: "/ranking", label: "Ranking" },
  { href: "/#connect", label: "Connect" },
  { href: "/#fallback", label: "Fallback" },
];

/** Header for every public page. */
export default function PublicHeader() {
  const pathname = usePathname();
  const { isDark, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/status", { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setSignedIn(data?.authenticated === true))
      .catch((reason) => reason?.name !== "AbortError" && setSignedIn(false));
    return () => controller.abort();
  }, []);

  const links = LINKS.map((link) => (
    <Link
      key={link.href}
      href={link.href}
      aria-current={pathname === link.href ? "page" : undefined}
      onClick={() => setOpen(false)}
      className={cn(
        "flex h-11 items-center rounded-md px-3 text-[15px] font-medium outline-none md:text-sm transition-colors duration-150 md:h-9",
        "focus-visible:ring-[3px] focus-visible:ring-ring/60",
        pathname === link.href ? "text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {link.label}
    </Link>
  ));

  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-2 px-5 sm:px-8">
        <Link
          href="/"
          aria-label={`${APP_CONFIG.name} home`}
          className="mr-4 flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          <BrandMark className="size-7" />
          <span className="font-display text-lg">{APP_CONFIG.name}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">{links}</nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Button variant="ghost" size="icon" className="max-sm:hidden" onClick={() => setLanguageOpen(true)} aria-label="Language" title="Language">
            <Globe />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="max-sm:hidden"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label={isDark ? "Use light theme" : "Use dark theme"}
            title={isDark ? "Use light theme" : "Use dark theme"}
          >
            {isDark ? <Sun /> : <Moon />}
          </Button>
          {signedIn ? (
            <Button asChild>
              <Link href="/dashboard">Open dashboard</Link>
            </Button>
          ) : (
            <div className={cn("flex items-center gap-2", signedIn === null && "invisible")}>
              <Button asChild variant="ghost" className="max-sm:hidden">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild>
                <Link href="/login?mode=register">Create account</Link>
              </Button>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="public-menu"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      {open ? (
        <div id="public-menu" className="absolute inset-x-0 top-full border-b bg-background px-5 pb-5 pt-2 md:hidden">
          <nav aria-label="Main" className="grid">{links}</nav>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {signedIn ? null : (
              <Button asChild variant="outline">
                <Link href="/login">Sign in</Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => setLanguageOpen(true)}>Language</Button>
            <Button variant="outline" onClick={() => setTheme(isDark ? "light" : "dark")}>{isDark ? "Light" : "Dark"}</Button>
          </div>
        </div>
      ) : null}
      <LanguageSwitcher isOpen={languageOpen} onClose={() => setLanguageOpen(false)} />
    </header>
  );
}
