"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, Menu, X } from "lucide-react";

import { APP_CONFIG } from "@/shared/constants/config";
import { cn } from "@/shared/utils/cn";
import BrandMark from "@/shared/components/BrandMark";
import LanguageSwitcher from "@/shared/components/LanguageSwitcher";
import { Button } from "@/shared/components/ui/button";
import { PUBLIC_BUTTON } from "./Section";

const LINKS = [
  { href: "/models", label: "Models" },
  { href: "/#cost", label: "Cost" },
  { href: "/#connect", label: "Connect" },
  { href: "/ranking", label: "Ranking" },
];

/** Header for every public page. */
export default function PublicHeader() {
  const pathname = usePathname();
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
        "font-label flex h-11 items-center rounded-sm px-2 uppercase outline-none transition-colors duration-150 md:h-6",
        "focus-visible:ring-[3px] focus-visible:ring-ring/60",
        pathname === link.href ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {link.label}
    </Link>
  ));

  return (
    <header className="sticky top-0 z-40 border-b border-grid-line bg-background">
      <div className="grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:px-5">
        <Link
          href="/"
          aria-label={`${APP_CONFIG.name} home`}
          className="flex items-center gap-2.5 justify-self-start rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          <BrandMark className="size-5" />
          <span className="font-mono text-sm font-semibold">{APP_CONFIG.name}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-2 md:flex">{links}</nav>

        <div className="col-start-3 flex items-center gap-1 justify-self-end">
          <Button variant="ghost" size="icon" className="max-sm:hidden" onClick={() => setLanguageOpen(true)} aria-label="Language" title="Language">
            <Globe />
          </Button>
          {signedIn ? (
            <Button asChild size="sm" className={PUBLIC_BUTTON}>
              <Link href="/dashboard">Dashboard</Link>
            </Button>
          ) : (
            <div className={cn("flex items-center gap-1", signedIn === null && "invisible")}>
              <Button asChild size="sm" variant="ghost" className={cn(PUBLIC_BUTTON, "text-muted-foreground max-sm:hidden")}>
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm" className={PUBLIC_BUTTON}>
                <Link href="/login?mode=register">Get started</Link>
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
        <div id="public-menu" className="absolute inset-x-0 top-full border-b border-grid-line bg-background px-3 pb-5 pt-2 md:hidden">
          <nav aria-label="Main" className="grid">{links}</nav>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {signedIn ? null : (
              <Button asChild variant="outline">
                <Link href="/login">Sign in</Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => setLanguageOpen(true)}>Language</Button>
          </div>
        </div>
      ) : null}
      <LanguageSwitcher isOpen={languageOpen} onClose={() => setLanguageOpen(false)} />
    </header>
  );
}
