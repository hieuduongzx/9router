"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import {
  ChevronsUpDown,
  Globe,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Sun,
  User,
  Wallet,
} from "lucide-react";

import { cn } from "@/shared/utils/cn";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useTheme } from "@/shared/hooks/useTheme";
import { notify } from "@/store/notificationStore";
import LanguageSwitcher from "./LanguageSwitcher";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

const CREDIT = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export function formatCredit(creditCents) {
  return Number.isSafeInteger(creditCents) ? CREDIT.format(creditCents / 100) : null;
}

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

async function signOut() {
  try {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (!res.ok) throw new Error();
    window.location.assign("/login");
  } catch {
    notify.error("Could not sign out. Try again.");
  }
}

/**
 * Identity menu of either panel. Administrators change panel from the product
 * name in the rail (see AppShell); access to /admin is enforced by dashboardGuard.
 */
export default function AccountMenu({ variant = "user", layout = "bar", onNavigate }) {
  const { status, account } = useAuthStatus();
  const { theme, setTheme } = useTheme();
  const [languageOpen, setLanguageOpen] = useState(false);
  const inAdmin = variant === "admin";
  const rail = layout === "rail";

  if (status === "loading") {
    return <span aria-hidden className={cn("animate-pulse rounded-full bg-secondary", rail ? "h-10 w-full" : "size-6")} />;
  }

  const name = account?.displayName || "Account";
  const initial = name.trim().charAt(0).toUpperCase() || "A";
  const credit = formatCredit(account?.creditCents);
  const base = inAdmin ? "/admin/account" : "/dashboard/account";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Account menu for ${name}`}
            className={cn(
              "flex items-center gap-2.5 rounded-md text-left text-foreground outline-none transition-colors duration-150",
              "hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60 data-[state=open]:bg-accent",
              rail ? "h-12 w-full px-2" : "h-8 rounded-full px-1",
            )}
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">
              {initial}
            </span>
            {rail ? (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-tight" data-i18n-skip="true">{name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{inAdmin ? "Administrator" : credit}</span>
                </span>
                <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </>
            ) : null}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align={rail ? "start" : "end"} side={rail ? "top" : "bottom"} className="w-64">
          <DropdownMenuLabel className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-bold" data-i18n-skip="true">{name}</span>
            {credit ? <span className="shrink-0 text-sm font-semibold">{credit}</span> : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild onSelect={onNavigate}>
            <Link href={inAdmin ? "/admin/billing" : "/dashboard/billing"}><Wallet />Billing</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild onSelect={onNavigate}>
            <Link href={base}><User />Profile</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild onSelect={onNavigate}>
            <Link href={`${base}?tab=security`}><Lock />Security</Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setLanguageOpen(true)}>
            <Globe />
            Language
          </DropdownMenuItem>
          <div className="flex items-center justify-between gap-2 py-1 pl-2 pr-1">
            <span className="text-sm">Theme</span>
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme} aria-label="Theme" className="flex gap-0.5 rounded-md bg-secondary p-0.5">
              {THEMES.map((option) => (
                <DropdownMenuRadioItem
                  key={option.value}
                  value={option.value}
                  showIndicator={false}
                  aria-label={option.label}
                  title={option.label}
                  onSelect={(event) => event.preventDefault()}
                  className="size-7 justify-center p-0 text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[state=checked]:bg-background data-[state=checked]:text-foreground dark:data-[state=checked]:bg-input"
                >
                  <option.icon aria-hidden className="size-4 text-current" />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={signOut}>
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LanguageSwitcher isOpen={languageOpen} onClose={() => setLanguageOpen(false)} />
    </>
  );
}

AccountMenu.propTypes = {
  variant: PropTypes.oneOf(["user", "admin"]),
  layout: PropTypes.oneOf(["bar", "rail"]),
  onNavigate: PropTypes.func,
};
