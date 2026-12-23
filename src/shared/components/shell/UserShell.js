"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import PropTypes from "prop-types";
import { Plus, Search } from "lucide-react";

import { cn } from "@/shared/utils/cn";
import { APP_CONFIG } from "@/shared/constants/config";
import { DASHBOARD_NAV_GROUPS, flattenNavForPalette, isPathActive } from "@/shared/constants/dashboardNav";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import AccountMenu, { formatCredit } from "../AccountMenu";
import BrandMark from "../BrandMark";
import JumpToPalette from "../JumpToPalette";
import { Button } from "../ui/button";
import PageTitle from "./PageTitle";
import UpdateNotice from "./UpdateNotice";
import { usePaletteShortcut } from "./useShellData";

const MAIN = DASHBOARD_NAV_GROUPS.find((group) => group.id === "main").items;
const PALETTE = flattenNavForPalette(DASHBOARD_NAV_GROUPS);

/**
 * The account holder's shell: five destinations fit in one bar, so there is no
 * sidebar. On phones the same five become a tab bar within thumb reach.
 */
export default function UserShell({ children, fullBleed = false }) {
  const pathname = usePathname() || "";
  const { account } = useAuthStatus();
  const [paletteOpen, setPaletteOpen] = useState(false);
  usePaletteShortcut(setPaletteOpen);
  const credit = formatCredit(account?.creditCents);
  const active = useMemo(
    () => MAIN.find((item) => isPathActive(pathname, item.href, item.exact))?.href,
    [pathname],
  );

  return (
    <div className={cn("flex min-h-dvh flex-col", fullBleed && "h-dvh")}>
      <header className="on-field sticky top-0 z-30 bg-field text-field-foreground">
        <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center gap-3 px-4 sm:px-6">
          <Link
            href="/dashboard"
            aria-label={`${APP_CONFIG.name} home`}
            className="flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-white/60"
          >
            <BrandMark className="size-8" />
            <span className="font-display text-lg md:max-lg:sr-only">{APP_CONFIG.name}</span>
          </Link>

          <nav aria-label="Dashboard" className="ml-4 hidden items-center gap-1 md:flex">
            {MAIN.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active === item.href ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center whitespace-nowrap rounded-md px-3 text-sm font-semibold outline-none transition-colors duration-150",
                  "focus-visible:ring-[3px] focus-visible:ring-white/60",
                  active === item.href ? "bg-white text-denom-ink" : "text-field-foreground hover:bg-field-raised",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="field"
              size="icon"
              className="bg-transparent"
              onClick={() => setPaletteOpen(true)}
              aria-label="Search pages and actions"
              aria-keyshortcuts="Meta+K Control+K"
              title="Search (Ctrl K)"
            >
              <Search />
            </Button>
            {credit ? (
              <Button asChild variant="card" className="px-3">
                <Link href="/dashboard/account?tab=wallet" aria-label={`Balance ${credit}. Add credit`}>
                  {credit}
                  <Plus />
                </Link>
              </Button>
            ) : null}
            <AccountMenu variant="user" />
          </div>
        </div>
      </header>

      <main
        className={cn(
          "w-full flex-1",
          fullBleed
            ? "flex min-h-0 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0"
            : "mx-auto max-w-[1320px] px-4 pb-28 pt-6 sm:px-6 sm:pt-9 md:pb-16",
        )}
      >
        {fullBleed ? null : (
          <>
            <div className="mb-4 empty:hidden">
              <UpdateNotice isAdmin={false} />
            </div>
            <PageTitle key={pathname} />
          </>
        )}
        {children}
      </main>

      <nav
        aria-label="Dashboard sections"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid h-16 grid-cols-5">
          {MAIN.map((item) => {
            const on = active === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
                  on ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className={cn("flex h-6 w-12 items-center justify-center rounded-full", on && "bg-accent")}>
                  <item.icon aria-hidden className="size-[18px]" />
                </span>
                <span className="max-w-full truncate px-1">{item.short || item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <JumpToPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={PALETTE}
        variant="user"
        canSwitchShell={account?.role === "admin"}
      />
    </div>
  );
}

UserShell.propTypes = { children: PropTypes.node, fullBleed: PropTypes.bool };
