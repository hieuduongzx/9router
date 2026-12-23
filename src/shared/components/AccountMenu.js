"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronDown, LayoutDashboard, LogOut, Plus, ShieldCheck, UserCog } from "lucide-react";

import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

const CREDIT_FORMAT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

/**
 * Identity menu. This is the ONE shell switch (DESIGN.md → "One switch between
 * the two shells"): "Admin panel" from the user shell, "My dashboard" from the
 * admin shell. It is plain full navigation — no cookie, no stored view mode.
 * The menu only offers the switch; `/admin` access is enforced by dashboardGuard.
 */
export default function AccountMenu({ displayName, role, creditCents, variant = "user", onLogout, onNavigate }) {
  if (!displayName) return null;

  const hasCredit = Number.isSafeInteger(creditCents);
  const formattedCredit = hasCredit ? CREDIT_FORMAT.format(creditCents / 100) : null;
  const initial = String(displayName || "A").trim().charAt(0).toUpperCase() || "A";
  const subtitle = [role || "user", formattedCredit].filter(Boolean).join(" · ");
  const isAdmin = role === "admin";
  const inAdminShell = variant === "admin";
  const accountHref = inAdminShell ? "/admin/account" : "/dashboard/account";
  const walletHref = `${accountHref}?tab=wallet`;

  return (
    <div className="flex shrink-0 items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title={displayName}
            aria-label={`Account menu for ${displayName}`}
            className="flex h-9 items-center gap-2 rounded-md px-1 text-left outline-none transition-colors duration-150 ease-snappy hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:bg-accent sm:pr-2"
          >
            <Avatar className="size-7">
              <AvatarFallback className="text-[11px] font-medium">{initial}</AvatarFallback>
            </Avatar>
            <span className="hidden min-w-0 max-w-[9rem] sm:block">
              <span className="block truncate text-sm font-medium leading-tight">{displayName}</span>
              <span className="block truncate text-xs capitalize text-muted-foreground">
                {subtitle}
              </span>
            </span>
            <ChevronDown aria-hidden className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="pb-2">
            <p className="truncate text-sm font-medium">{displayName}</p>
            <p className="mt-0.5 text-xs font-normal capitalize text-muted-foreground">
              {role || "user"} account
            </p>
          </DropdownMenuLabel>

          {hasCredit ? (
            <>
              <DropdownMenuSeparator />
              <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                <span className="text-xs text-muted-foreground">Balance</span>
                <span className="font-mono text-sm font-medium tabular-nums">
                  {formattedCredit}
                </span>
              </div>
              <DropdownMenuItem asChild className="sm:hidden" onSelect={() => onNavigate?.()}>
                <Link href={walletHref}>
                  <Plus />
                  Add credit
                </Link>
              </DropdownMenuItem>
            </>
          ) : null}

          <DropdownMenuSeparator />

          {isAdmin ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel className="pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Shell
                </DropdownMenuLabel>
                <DropdownMenuItem asChild onSelect={() => onNavigate?.()}>
                  <a href={inAdminShell ? "/dashboard" : "/admin"}>
                    {inAdminShell ? <LayoutDashboard /> : <ShieldCheck />}
                    {inAdminShell ? "My dashboard" : "Admin panel"}
                    <DropdownMenuShortcut className="tracking-normal">
                      {inAdminShell ? "in Admin" : "in Dashboard"}
                    </DropdownMenuShortcut>
                  </a>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          ) : null}

          <DropdownMenuItem asChild onSelect={() => onNavigate?.()}>
            <Link href={accountHref}>
              <UserCog />
              Profile &amp; account
            </Link>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem variant="destructive" onSelect={onLogout}>
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {hasCredit ? (
        <Button
          asChild
          variant="outline"
          size="icon-sm"
          className="hidden sm:inline-flex"
          onClick={() => onNavigate?.()}
        >
          <Link href={walletHref} aria-label="Add credit" title="Add credit">
            <Plus />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

AccountMenu.propTypes = {
  displayName: PropTypes.string,
  role: PropTypes.string,
  creditCents: PropTypes.number,
  variant: PropTypes.oneOf(["user", "admin"]),
  onLogout: PropTypes.func.isRequired,
  onNavigate: PropTypes.func,
};
