"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import PropTypes from "prop-types";
import { ChevronDown, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";

import { cn } from "@/shared/utils/cn";
import { APP_CONFIG } from "@/shared/constants/config";
import {
  ADMIN_NAV_GROUPS,
  flattenNavForPalette,
  isPathActive,
  visibleNavItems,
} from "@/shared/constants/dashboardNav";
import { useSidebarCollapsed } from "@/shared/hooks/useSidebarCollapsed";
import AccountMenu from "../AccountMenu";
import BrandMark from "../BrandMark";
import JumpToPalette from "../JumpToPalette";
import { Button } from "../ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import PageTitle from "./PageTitle";
import UpdateNotice from "./UpdateNotice";
import { usePaletteShortcut, useProviderHealth, useTranslatorEnabled } from "./useShellData";

const ROW = cn(
  "group flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-sm font-medium outline-none",
  "transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
);

function Row({ as: Comp = Link, item, label, active, collapsed, trailing, alert, nested = false, ...props }) {
  const row = (
    <Comp
      aria-current={active && Comp === Link ? "page" : undefined}
      className={cn(
        ROW,
        active ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
        collapsed && "justify-center px-0",
        nested && "h-8 pl-10",
      )}
      {...props}
    >
      {nested ? null : (
        <span className="relative flex shrink-0">
          <item.icon aria-hidden className="size-[18px]" />
          {collapsed && alert ? <span aria-hidden className="absolute -right-1 -top-1 size-2 rounded-full bg-destructive" /> : null}
        </span>
      )}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate text-left"}>{label || item.label}</span>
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
          <ChevronDown
            aria-hidden
            className={cn("size-4 shrink-0 transition-transform duration-200", expanded && "rotate-180")}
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

function Rail({ groups, collapsed = false, onCollapse, onNavigate, onSearch, errors, drawer = false }) {
  const pathname = usePathname() || "";
  const errorText = errors > 0 ? `${errors} connection${errors === 1 ? "" : "s"} in error` : "";

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <div className={cn("flex h-16 shrink-0 items-center gap-2", collapsed ? "justify-center" : "pl-4 pr-3")}>
        <Link
          href="/admin"
          onClick={onNavigate}
          aria-label={`${APP_CONFIG.name} admin home`}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 data-collapsed:flex-none"
          data-collapsed={collapsed ? "" : undefined}
        >
          <BrandMark className="size-8 shrink-0" />
          {collapsed ? null : (
            <span className="min-w-0 leading-none">
              <span className="font-display block text-lg leading-none">{APP_CONFIG.name}</span>
              <span className="mt-1 block text-xs font-medium text-muted-foreground">Admin</span>
            </span>
          )}
        </Link>
        {drawer ? (
          <Button variant="ghost" size="icon-sm" onClick={onNavigate} aria-label="Close navigation">
            <X />
          </Button>
        ) : null}
      </div>

      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search pages and actions"
          aria-keyshortcuts="Meta+K Control+K"
          className={cn(ROW, "border border-input text-muted-foreground hover:bg-accent hover:text-foreground", collapsed && "justify-center px-0")}
        >
          <Search aria-hidden className="size-4 shrink-0" />
          {collapsed ? null : (
            <>
              <span className="flex-1 text-left">Search</span>
              <kbd className="font-sans text-xs">Ctrl K</kbd>
            </>
          )}
        </button>
      </div>

      <nav aria-label="Admin" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <div key={group.id} role="group" aria-label={group.label} className="mt-4 flex flex-col gap-0.5 first:mt-2">
            {collapsed ? null : <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>}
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
                        className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground"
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

      <div className="flex shrink-0 flex-col gap-1 border-t p-3">
        {collapsed ? null : <UpdateNotice isAdmin fullWidth />}
        <div className={cn("flex items-center gap-1", collapsed && "flex-col")}>
          <div className={cn("min-w-0", !collapsed && "flex-1")}>
            <AccountMenu variant="admin" layout={collapsed ? "bar" : "rail"} onNavigate={onNavigate} />
          </div>
          {drawer ? null : (
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              onClick={() => onCollapse(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The operator's shell: many destinations, so a full-height rail. */
export default function AdminShell({ children, fullBleed = false }) {
  const pathname = usePathname() || "";
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuRef = useRef(null);
  usePaletteShortcut(setPaletteOpen);

  const enableTranslator = useTranslatorEnabled(true);
  const errors = useProviderHealth(true)?.errors || 0;
  const groups = useMemo(
    () =>
      ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: visibleNavItems(group.items, { isAdmin: true, enableTranslator }),
      })).filter((group) => group.items.length > 0),
    [enableTranslator],
  );
  const paletteItems = useMemo(() => flattenNavForPalette(groups), [groups]);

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

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-r transition-[width] duration-200 ease-snappy lg:block",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <Rail groups={groups} collapsed={collapsed} onCollapse={setCollapsed} onSearch={openPalette} errors={errors} />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-3 lg:hidden">
        <Button ref={menuRef} variant="ghost" size="icon" onClick={() => setDrawerOpen(true)} aria-label="Open navigation">
          <Menu />
        </Button>
        <BrandMark className="size-7" />
        <span className="font-display">{APP_CONFIG.name}</span>
        <span className="text-xs font-medium text-muted-foreground">Admin</span>
        <span className="ml-auto">
          <AccountMenu variant="admin" />
        </span>
      </header>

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
          <SheetDescription className="sr-only">Admin pages</SheetDescription>
          <Rail groups={groups} drawer onNavigate={() => setDrawerOpen(false)} onSearch={openPalette} errors={errors} />
        </SheetContent>
      </Sheet>

      <main
        className={cn(
          "min-w-0 flex-1",
          fullBleed
            ? "flex h-[calc(100dvh-3.5rem)] flex-col lg:h-dvh"
            : "px-4 pb-16 pt-6 sm:px-6 sm:pt-8 xl:px-10",
        )}
      >
        {fullBleed ? (
          children
        ) : (
          <div className="mx-auto w-full max-w-[1440px]">
            <PageTitle key={pathname} />
            {children}
          </div>
        )}
      </main>

      <JumpToPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} variant="admin" canSwitchShell />
    </div>
  );
}

AdminShell.propTypes = { children: PropTypes.node, fullBleed: PropTypes.bool };
