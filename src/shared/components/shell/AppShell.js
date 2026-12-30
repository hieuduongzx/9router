"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import PropTypes from "prop-types";
import { ArrowLeftRight, Check, ChevronRight, ChevronsUpDown, CircleAlert, PanelLeft, Plus, Search, X } from "lucide-react";

import { cn } from "@/shared/utils/cn";
import { APP_CONFIG } from "@/shared/constants/config";
import {
  ADMIN_NAV_GROUPS,
  DASHBOARD_NAV_GROUPS,
  flattenNavForPalette,
  isPathActive,
  visibleNavItems,
} from "@/shared/constants/dashboardNav";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useSidebarCollapsed } from "@/shared/hooks/useSidebarCollapsed";
import { useSpendAlerts } from "@/shared/hooks/useSpendAlerts";
import { spendState } from "@/shared/utils/spendAlerts";
import AccountMenu, { formatCredit } from "../AccountMenu";
import BrandMark from "../BrandMark";
import JumpToPalette from "../JumpToPalette";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import PageTitle, { PageCrumbs } from "./PageTitle";
import SpendAlerts from "./SpendAlerts";
import UpdateNotice from "./UpdateNotice";
import { PILL } from "./pill";
import { usePaletteShortcut, useProviderHealth, useTranslatorEnabled } from "./useShellData";

const ROW = cn(
  "group flex h-7 w-full items-center gap-2.5 rounded-md px-2 text-sm font-medium outline-none max-lg:h-9",
  "transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
);

function Row({ as: Comp = Link, item, active, collapsed, trailing, alert, nested = false, ...props }) {
  const row = (
    <Comp
      aria-current={active && Comp === Link ? "page" : undefined}
      className={cn(
        ROW,
        active ? "bg-foreground/8 font-semibold dark:bg-secondary" : "hover:bg-foreground/5 dark:text-muted-foreground dark:hover:text-foreground",
        collapsed && "justify-center px-0",
        nested && "pl-8.5",
      )}
      {...props}
    >
      {nested ? null : (
        <span className="relative flex shrink-0">
          <item.icon aria-hidden className="size-4" strokeWidth={active ? 2.25 : 1.75} />
          {collapsed && alert ? <span aria-hidden className="absolute -right-1 -top-1 size-2 rounded-full bg-foreground ring-1 ring-canvas" /> : null}
        </span>
      )}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate text-left"}>{item.label}</span>
      {collapsed ? null : trailing}
    </Comp>
  );
  if (!collapsed) return row;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{row}</TooltipTrigger>
      <TooltipContent side="right">{alert ? `${item.label}: ${alert}` : item.label}</TooltipContent>
    </Tooltip>
  );
}

/** A nav item with children: a disclosure, not a destination. */
function Submenu({ item, pathname, collapsed, onNavigate, onExpandRail }) {
  const inside = isPathActive(pathname, item.href);
  const [open, setOpen] = useState(inside);
  const [wasInside, setWasInside] = useState(inside);
  // Set during render so the list is already open on the first paint after a
  // route change.
  if (inside !== wasInside) {
    setWasInside(inside);
    if (inside) setOpen(true);
  }
  const expanded = open && !collapsed;

  return (
    <>
      <Row
        as="button"
        type="button"
        item={item}
        active={inside && !expanded}
        collapsed={collapsed}
        aria-expanded={expanded}
        onClick={() => {
          // There is no room for a nested list on the narrow rail.
          if (collapsed) {
            onExpandRail();
            setOpen(true);
          } else setOpen((value) => !value);
        }}
        trailing={
          <ChevronRight
            aria-hidden
            className={cn("size-3.5 shrink-0 transition-transform duration-200", expanded && "rotate-90")}
          />
        }
      />
      {expanded
        ? item.children.map((child) => (
            <Row key={child.href} href={child.href} item={child} nested active={isPathActive(pathname, child.href)} onClick={onNavigate} />
          ))
        : null}
    </>
  );
}

/** Product name. For an administrator it is also the switch between the two panels. */
function Workspace({ inAdmin, isAdmin, collapsed, onNavigate }) {
  const home = inAdmin ? "/admin" : "/dashboard";
  const label = inAdmin ? "Admin" : APP_CONFIG.name;
  const face = (
    <>
      <BrandMark className="size-5 shrink-0" />
      {collapsed ? null : <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold">{label}</span>}
    </>
  );
  const shape = cn(
    "flex h-8 min-w-0 items-center gap-2 rounded-md px-1.5 outline-none hover:bg-foreground/5 focus-visible:ring-[3px] focus-visible:ring-ring/60 data-[state=open]:bg-foreground/5",
    collapsed ? "justify-center" : "w-full",
  );

  if (!isAdmin) {
    return <Link href={home} onClick={onNavigate} aria-label={`${APP_CONFIG.name} home`} className={shape}>{face}</Link>;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Switch panel" className={shape}>
          {face}
          {collapsed ? null : <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 dark:text-muted-foreground" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {[["/dashboard", "My dashboard", !inAdmin], ["/admin", "Admin panel", inAdmin]].map(([href, text, current]) => (
          <DropdownMenuItem key={href} asChild>
            {/* A full navigation: each panel is its own route group. */}
            <a href={href} aria-current={current ? "true" : undefined}>
              {current ? <Check /> : <ArrowLeftRight />}
              {text}
            </a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Rail({ groups, inAdmin, isAdmin, collapsed = false, onCollapse, onNavigate, onSearch, errors = 0, drawer = false }) {
  const pathname = usePathname() || "";
  const errorText = errors > 0 ? `${errors} connection${errors === 1 ? "" : "s"} in error` : "";

  return (
    <div className="flex h-full flex-col bg-canvas text-black dark:text-foreground">
      <div className="flex h-12 shrink-0 items-center gap-1 px-2">
        <div className="min-w-0 flex-1">
          <Workspace inAdmin={inAdmin} isAdmin={isAdmin} collapsed={collapsed} onNavigate={onNavigate} />
        </div>
        {drawer ? (
          <Button variant="ghost" size="icon-sm" className="text-inherit" onClick={onNavigate} aria-label="Close navigation">
            <X />
          </Button>
        ) : null}
      </div>

      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search pages and actions"
          aria-keyshortcuts="Meta+K Control+K"
          className={cn(ROW, "border bg-control shadow-lift hover:border-foreground/30 dark:text-muted-foreground dark:hover:text-foreground", collapsed && "justify-center px-0")}
        >
          <Search aria-hidden className="size-3.5 shrink-0" />
          {collapsed ? null : (
            <>
              <span className="flex-1 text-left">Search</span>
              <kbd className="font-sans text-xs">Ctrl K</kbd>
            </>
          )}
        </button>
      </div>

      <nav aria-label={inAdmin ? "Admin" : "Dashboard"} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {groups.map((group) => (
          <div key={group.id} role="group" aria-label={group.label} className="mt-4 flex flex-col gap-px first:mt-1">
            {collapsed || group.id === "main" ? null : <p className="px-2 pb-1 text-xs font-medium dark:text-muted-foreground">{group.label}</p>}
            {group.items.map((item) =>
              item.children?.length ? (
                <Submenu
                  key={item.href}
                  item={item}
                  pathname={pathname}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                  onExpandRail={() => onCollapse?.(false)}
                />
              ) : (
                <Row
                  key={item.href}
                  href={item.href}
                  item={item}
                  collapsed={collapsed}
                  active={isPathActive(pathname, item.href, item.exact)}
                  onClick={onNavigate}
                  alert={item.badge === "providerHealth" ? errorText : ""}
                  trailing={
                    item.badge === "providerHealth" && errors > 0 ? (
                      <span
                        title={errorText}
                        className="flex h-4 min-w-4 items-center justify-center rounded-sm bg-foreground px-1 text-[11px] font-semibold leading-none text-background"
                      >
                        {errors}
                        <span className="sr-only"> connections in error</span>
                      </span>
                    ) : null
                  }
                />
              ),
            )}
          </div>
        ))}
      </nav>

      {collapsed ? null : (
        <div className="shrink-0 p-2 empty:hidden">
          <UpdateNotice isAdmin={inAdmin} fullWidth />
        </div>
      )}
    </div>
  );
}

/** What is left to spend, and the way to add more. Red when calls are being refused. */
function BalancePill({ account }) {
  const { alerts } = useSpendAlerts();
  const credit = formatCredit(account?.creditCents);
  if (!credit) return null;
  const state = spendState({ balanceCents: account.creditCents, alerts, isAdmin: account.role === "admin" })?.balance;

  return (
    <Link
      href="/dashboard/billing"
      aria-label={`Balance ${credit}. Add credit`}
      className={cn(PILL, state === "empty" && "border-destructive/30", state === "low" && "border-warning/40")}
    >
      {state === "empty" || state === "low" ? (
        <CircleAlert aria-hidden className={state === "empty" ? "text-destructive" : "text-warning"} />
      ) : null}
      {state === "empty" ? <span className="text-destructive">Balance empty</span> : <span>{credit}</span>}
      {state === "empty" || state === "low" ? (
        <span className="max-sm:hidden">Top up</span>
      ) : (
        <Plus aria-hidden className="text-muted-foreground" />
      )}
    </Link>
  );
}

function HealthPill({ errors }) {
  if (!errors) return null;
  return (
    <Link href="/admin/providers" className={cn(PILL, "border-destructive/30")}>
      <CircleAlert aria-hidden className="text-destructive" />
      <span className="text-destructive">{errors === 1 ? "1 connection down" : `${errors} connections down`}</span>
    </Link>
  );
}

/**
 * One frame for both panels: the rail sits on the canvas, the page is an inset
 * panel beside it. The window scrolls, not the panel, so the browser keeps its
 * own scroll restoration; the sticky bar repeats the panel's rounded top edge.
 */
export default function AppShell({ children, variant = "user", fullBleed = false }) {
  const inAdmin = variant === "admin";
  const pathname = usePathname() || "";
  const { account } = useAuthStatus();
  const isAdmin = inAdmin || account?.role === "admin";
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuRef = useRef(null);
  usePaletteShortcut(setPaletteOpen);

  const enableTranslator = useTranslatorEnabled(inAdmin);
  const errors = useProviderHealth(inAdmin)?.errors || 0;
  const groups = useMemo(
    () =>
      (inAdmin ? ADMIN_NAV_GROUPS : DASHBOARD_NAV_GROUPS)
        .map((group) => ({ ...group, items: visibleNavItems(group.items, { isAdmin, enableTranslator }) }))
        .filter((group) => group.items.length > 0),
    [inAdmin, isAdmin, enableTranslator],
  );
  const paletteItems = useMemo(() => flattenNavForPalette(groups), [groups]);
  const tabs = useMemo(() => groups.flatMap((group) => group.items).filter((item) => item.tab), [groups]);

  // Widening past `lg` swaps the drawer for the rail; close it so a trapped
  // sheet isn't left open behind the desktop layout.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const onChange = (event) => event.matches && setDrawerOpen(false);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const openPalette = () => {
    setDrawerOpen(false);
    setPaletteOpen(true);
  };
  const rail = { groups, inAdmin, isAdmin, onSearch: openPalette, errors };

  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-200 ease-snappy lg:block",
          collapsed ? "w-12" : "w-56",
        )}
      >
        <Rail {...rail} collapsed={collapsed} onCollapse={setCollapsed} />
      </aside>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-72 max-w-[85vw] gap-0 p-0 lg:hidden"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuRef.current?.focus();
          }}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">{inAdmin ? "Admin pages" : "Dashboard pages"}</SheetDescription>
          <Rail {...rail} drawer onNavigate={() => setDrawerOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className={cn("flex min-w-0 flex-1 flex-col lg:pb-2 lg:pr-2", fullBleed && "h-dvh")}>
        <div className="sticky top-0 z-30 bg-canvas lg:pt-2">
          <header className="flex h-12 items-center gap-2 border-b bg-background px-2 sm:px-3 lg:h-10 lg:rounded-t-2xl lg:border-x lg:border-t">
            <Button
              ref={menuRef}
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
            >
              <PanelLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground max-lg:hidden"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <PanelLeft />
            </Button>
            <PageCrumbs />
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {inAdmin ? <HealthPill errors={errors} /> : (
                <>
                  <SpendAlerts />
                  <BalancePill account={account} />
                </>
              )}
              <AccountMenu variant={variant} />
            </div>
          </header>
        </div>

        <main
          className={cn(
            "flex min-w-0 flex-1 flex-col bg-background lg:rounded-b-2xl lg:border-x lg:border-b",
            fullBleed
              ? cn("min-h-0 overflow-hidden", !inAdmin && "max-md:pb-[calc(3.75rem+env(safe-area-inset-bottom))]")
              : cn("px-4 pt-6 sm:px-6 sm:pt-8 xl:px-10", inAdmin ? "pb-16" : "pb-28 md:pb-16"),
          )}
        >
          {fullBleed ? children : (
            <div className={cn("mx-auto w-full", inAdmin ? "max-w-[1360px]" : "max-w-[1120px]")}>
              <PageTitle key={pathname} />
              {children}
            </div>
          )}
        </main>
      </div>

      {inAdmin ? null : (
        <nav
          aria-label="Dashboard sections"
          className="fixed inset-x-0 bottom-0 z-30 border-t bg-background pb-[env(safe-area-inset-bottom)] text-black md:hidden dark:text-foreground"
        >
          <div className="grid h-15 grid-cols-5">
            {tabs.map((item) => {
              const on = isPathActive(pathname, item.href, item.exact);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "relative flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
                    on ? "font-semibold before:absolute before:inset-x-5 before:-top-px before:h-0.5 before:bg-foreground" : "dark:text-muted-foreground",
                  )}
                >
                  <item.icon aria-hidden className="size-[18px]" strokeWidth={on ? 2.25 : 1.75} />
                  <span className="max-w-full truncate px-1 max-[355px]:px-0 max-[355px]:text-[10px]">{item.short || item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <JumpToPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} variant={variant} canSwitchShell={isAdmin} />
    </div>
  );
}

AppShell.propTypes = {
  children: PropTypes.node,
  variant: PropTypes.oneOf(["user", "admin"]),
  fullBleed: PropTypes.bool,
};
