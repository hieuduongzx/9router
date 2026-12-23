"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import PropTypes from "prop-types";
import {
  ChevronDown,
  Download,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  Search,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";

import { cn } from "@/shared/utils/cn";
import { APP_CONFIG, UPDATER_CONFIG } from "@/shared/constants/config";
import {
  ADMIN_NAV_GROUPS,
  DASHBOARD_NAV_GROUPS,
  flattenNavForPalette,
  visibleNavItems,
} from "@/shared/constants/dashboardNav";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useSidebarCollapsed } from "@/shared/hooks/useSidebarCollapsed";
import { useTheme } from "@/shared/hooks/useTheme";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { summarizeProviderHealth } from "@/shared/utils/providerHealth";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Separator } from "./ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import JumpToPalette from "./JumpToPalette";
import HeaderLanguage from "./HeaderLanguage";
import { ConfirmModal } from "./Modal";

/**
 * The one dashboard rail, for both the user and admin shells.
 *
 * There used to be two ~600-line sidebars plus a dead third copy, each with its
 * own `NavItem`, group label and update strip. `variant` is the only difference
 * that matters: which nav groups to read and whether the admin indicator shows.
 * The wordmark always reads `Router2k`; the admin shell adds an explicit
 * `Admin` badge (and a shield mark on the collapsed rail) so an administrator
 * can never lose track of which shell they are in.
 */
const VARIANTS = {
  user: {
    groups: DASHBOARD_NAV_GROUPS,
    home: "/dashboard",
    navLabel: "Dashboard",
  },
  admin: {
    groups: ADMIN_NAV_GROUPS,
    home: "/admin",
    navLabel: "Admin dashboard",
  },
};

function isPathActive(pathname, href, exact = false) {
  // Strip the query so a `?tab=` row still matches its own pathname.
  const base = href.split("?")[0];
  if (exact) return pathname === base || pathname === `${base}/`;
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * Provider connection health for the admin rail's "Providers" row. One
 * request per page load, shared by the desktop rail and the mobile drawer
 * (two Sidebar instances) through a short-lived module cache.
 */
const HEALTH_TTL_MS = 60_000;
let healthCache = { at: 0, promise: null };

function loadProviderHealth() {
  const now = Date.now();
  if (healthCache.promise && now - healthCache.at < HEALTH_TTL_MS) return healthCache.promise;
  const promise = fetch("/api/providers", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => (data ? summarizeProviderHealth(data.connections) : null))
    .catch(() => null);
  healthCache = { at: now, promise };
  return promise;
}

function useProviderHealth(enabled) {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    loadProviderHealth().then((summary) => {
      if (!cancelled) setHealth(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return health;
}

function NavRow({
  as: Comp = Link,
  label,
  icon: ItemIcon,
  active,
  collapsed,
  nested = false,
  trailing,
  indicator,
  tooltip,
  className,
  ...props
}) {
  const row = (
    <Comp
      aria-current={active && Comp === Link ? "page" : undefined}
      className={cn(
        "group relative flex h-8 w-full items-center rounded-md text-sm outline-none",
        "transition-colors duration-150 ease-snappy",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50",
        collapsed ? "justify-center px-0" : cn("gap-2.5 pr-2", nested ? "pl-2" : "pl-2.5"),
        // Active: accent fill + a 2px indicator bar on the leading edge.
        active
          ? cn(
              "bg-accent font-medium text-foreground",
              "before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary",
            )
          : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
        className,
      )}
      {...props}
    >
      {ItemIcon ? (
        <span className="relative flex shrink-0">
          <ItemIcon
            aria-hidden
            className={cn("size-4", active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}
          />
          {collapsed && indicator ? (
            <span
              aria-hidden
              className="absolute -right-1 -top-1 size-2 rounded-full bg-destructive ring-2 ring-sidebar"
            />
          ) : null}
        </span>
      ) : null}
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate text-left"}>{label}</span>
      {collapsed ? null : trailing}
    </Comp>
  );

  // Collapsed to 64px the label is `sr-only`, so a tooltip is the only way to
  // read a row without expanding the rail.
  if (!collapsed) return row;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{row}</TooltipTrigger>
      <TooltipContent side="right">{tooltip || label}</TooltipContent>
    </Tooltip>
  );
}

function GroupLabel({ children, collapsed }) {
  if (collapsed) {
    return (
      <div className="px-3 pb-1.5 pt-3" aria-hidden>
        <Separator />
      </div>
    );
  }
  return (
    <p className="px-2.5 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </p>
  );
}

/** A nav item with children: a disclosure, not a destination. */
function NavSubmenu({ item, pathname, collapsed, onNavigate, onExpandRail }) {
  const sectionActive = isPathActive(pathname, item.href);
  const [open, setOpen] = useState(sectionActive);
  const [lastActive, setLastActive] = useState(sectionActive);

  // Navigating into the section opens it; done during render so the panel is
  // already open on the first paint after a route change.
  if (sectionActive !== lastActive) {
    setLastActive(sectionActive);
    if (sectionActive) setOpen(true);
  }

  const expanded = open && !collapsed;

  return (
    <>
      <NavRow
        as="button"
        type="button"
        label={item.label}
        icon={item.icon}
        active={sectionActive && !expanded}
        collapsed={collapsed}
        aria-expanded={expanded}
        className={sectionActive && expanded ? "font-medium text-foreground" : undefined}
        onClick={() => {
          // A nested list has nowhere to render at 64px, so opening it has to
          // expand the rail first.
          if (collapsed) {
            onExpandRail();
            setOpen(true);
            return;
          }
          setOpen((value) => !value);
        }}
        trailing={
          <ChevronDown
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
              expanded && "rotate-180",
            )}
          />
        }
      />
      <div
        inert={expanded ? undefined : true}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="ml-[19px] border-l pl-1.5">
            {item.children.map((child) => (
              <NavRow
                key={child.href}
                href={child.href}
                label={child.label}
                icon={child.icon}
                nested
                active={isPathActive(pathname, child.href)}
                onClick={onNavigate}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

const THEME_CYCLE = {
  light: { next: "dark", icon: Sun, label: "Light" },
  dark: { next: "system", icon: Moon, label: "Dark" },
  system: { next: "light", icon: Monitor, label: "System" },
};

/** Light → Dark → System cycle; the tooltip names the current and next mode. */
function ThemeCycleButton({ side = "top" }) {
  const { theme, setTheme } = useTheme();
  const current = THEME_CYCLE[theme] || THEME_CYCLE.system;
  const next = THEME_CYCLE[current.next];
  const ThemeIcon = current.icon;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setTheme(current.next)}
          aria-label={`Theme: ${current.label}. Switch to ${next.label}`}
        >
          <ThemeIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>
        Theme: {current.label} · switch to {next.label}
      </TooltipContent>
    </Tooltip>
  );
}

ThemeCycleButton.propTypes = { side: PropTypes.string };

export default function Sidebar({ variant = "user", onClose }) {
  const config = VARIANTS[variant] || VARIANTS.user;
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const accountTab = searchParams?.get("tab") || "profile";

  // Which shell is mounted *is* the answer: `/admin/*` is only reachable with an
  // admin session (dashboardGuard). This used to be re-derived from an
  // `/api/auth/status` fetch that was never repeated on navigation, so the rail
  // could disagree with the layout it was rendered in and silently drop rows.
  const isAdmin = variant === "admin";
  // Presentation only: whether to offer the ⌘K shell switch from the user
  // shell. Access to /admin is still enforced server-side by dashboardGuard.
  const { account } = useAuthStatus();
  const canSwitchShell = isAdmin || account?.role === "admin";

  const [enableTranslator, setEnableTranslator] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDisconnected, setIsDisconnected] = useState(false);
  const [shutdownCountdown, setShutdownCountdown] = useState(0);
  const { copied, copy } = useCopyToClipboard(2000);
  const [storedCollapsed, setCollapsed] = useSidebarCollapsed();
  const providerHealth = useProviderHealth(isAdmin);

  const INSTALL_CMD = UPDATER_CONFIG.installCmdLatest;
  const isDrawer = Boolean(onClose);
  // The mobile drawer is always full width — collapsing it makes no sense.
  const collapsed = storedCollapsed && !isDrawer;

  const navGroups = useMemo(
    () =>
      config.groups
        .map((group) => ({
          ...group,
          items: visibleNavItems(group.items, { isAdmin, enableTranslator }),
        }))
        .filter((group) => group.items.length > 0),
    [config.groups, isAdmin, enableTranslator],
  );

  const paletteItems = useMemo(() => flattenNavForPalette(navGroups), [navGroups]);

  useEffect(() => {
    if (isDrawer) return undefined;
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDrawer]);

  // Only the admin rail has a translator-gated row, so only it needs settings.
  useEffect(() => {
    if (!isAdmin) return undefined;
    const controller = new AbortController();
    fetch("/api/settings", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((settings) => {
        if (settings?.enableTranslator) setEnableTranslator(true);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isAdmin]);

  useEffect(() => {
    const controller = new AbortController();
    // Check independently for both shells. The same Sidebar is mounted for
    // users and admins, and a cached response or shell transition must not
    // hide the release notice from regular accounts.
    fetch("/api/version", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUpdateInfo(data?.hasUpdate ? data : null))
      .catch(() => {});
    return () => controller.abort();
  }, [variant]);

  const handleCopyAndShutdown = async () => {
    copy(INSTALL_CMD);
    let remaining = UPDATER_CONFIG.shutdownCountdownSec;
    setShutdownCountdown(remaining);
    const timer = setInterval(() => {
      remaining -= 1;
      setShutdownCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        fetch("/api/version/shutdown", { method: "POST" }).catch(() => {});
        setIsDisconnected(true);
        setIsUpdating(false);
      }
    }, 1000);
  };

  const providerErrors = providerHealth?.errors || 0;
  const rowBadge = (item) => {
    if (item.badge !== "providerHealth" || providerErrors <= 0) return {};
    const text = `${providerErrors} connection${providerErrors === 1 ? "" : "s"} in error`;
    return {
      indicator: true,
      tooltip: `${item.label} · ${text}`,
      trailing: (
        <span
          title={text}
          className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-md border border-destructive/25 bg-destructive/10 px-1 font-mono text-[10px] font-semibold text-destructive"
        >
          {providerErrors}
          <span className="sr-only"> {text}</span>
        </span>
      ),
    };
  };

  const brandLink = (
    <Link
      href={config.home}
      onClick={onClose}
      aria-label={isAdmin ? `${APP_CONFIG.name} admin panel home` : `${APP_CONFIG.name} home`}
      className={cn(
        "flex items-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        collapsed ? "justify-center" : "min-w-0 flex-1 gap-2.5 px-1 py-1.5",
      )}
    >
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Route aria-hidden className="size-4" />
        {isAdmin && collapsed ? (
          <span
            aria-hidden
            className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border border-sidebar bg-foreground text-background ring-1 ring-border"
          >
            <ShieldCheck className="size-2.5" />
          </span>
        ) : null}
      </span>
      {collapsed ? null : (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate font-semibold tracking-tight">{APP_CONFIG.name}</span>
          {isAdmin ? (
            <Badge variant="outline" size="sm" className="gap-1 font-medium text-foreground">
              <ShieldCheck aria-hidden />
              Admin
            </Badge>
          ) : null}
        </span>
      )}
    </Link>
  );

  return (
    <>
      <aside
        className={cn(
          "flex h-full min-h-full shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground",
          "transition-[width] duration-200 ease-out",
          collapsed ? "w-16" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b",
            collapsed ? "justify-center px-0" : "gap-2 px-3",
          )}
        >
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>{brandLink}</TooltipTrigger>
              <TooltipContent side="right">
                {isAdmin ? `${APP_CONFIG.name} · Admin panel` : APP_CONFIG.name}
              </TooltipContent>
            </Tooltip>
          ) : (
            brandLink
          )}
          {onClose ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close navigation"
              className="shrink-0 lg:hidden"
            >
              <X />
            </Button>
          ) : null}
        </div>

        <div className={cn("shrink-0", collapsed ? "flex justify-center pb-1 pt-3" : "px-2.5 pb-1 pt-3")}>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Search pages and actions"
            aria-label="Search pages and actions"
            aria-haspopup="dialog"
            aria-keyshortcuts="Meta+K Control+K"
            className={cn(
              "flex items-center rounded-md border border-input bg-background text-muted-foreground transition-colors duration-150 ease-snappy",
              "hover:border-foreground/20 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              collapsed ? "size-8 justify-center" : "h-8 w-full gap-2 px-2.5",
            )}
          >
            <Search aria-hidden className="size-3.5 shrink-0" />
            {collapsed ? null : (
              <>
                <span className="min-w-0 flex-1 truncate text-left text-sm">Search…</span>
                <kbd className="shrink-0 rounded border bg-muted px-1 font-mono text-[10px] font-medium text-muted-foreground">
                  ⌘K
                </kbd>
              </>
            )}
          </button>
        </div>

        {updateInfo ? (
          <div className={cn("shrink-0", collapsed ? "flex justify-center py-2" : "px-2.5 pt-2")}>
            {collapsed ? (
              isAdmin ? (
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setShowUpdateModal(true)}
                  aria-label="Update available"
                  title="Update available"
                >
                  <Download />
                </Button>
              ) : (
                <span aria-label="Update available" title="Update available" className="flex size-8 items-center justify-center text-muted-foreground">
                  <Download aria-hidden className="size-4" />
                </span>
              )
            ) : (
              <div className="rounded-lg border bg-card p-2.5">
                {/* Deliberately no version number — see DESIGN.md. */}
                <p className="flex items-center gap-2 text-xs font-medium">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-info" />
                  A newer release is available
                </p>
                {isAdmin ? (
                  <div className="mt-2 flex items-center gap-1.5">
                    <Button size="xs" onClick={() => setShowUpdateModal(true)}>
                      <Download />
                      Update
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => copy(INSTALL_CMD)}
                      title={INSTALL_CMD}
                    >
                      {copied ? "Copied" : "Command"}
                    </Button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Ask an administrator to install the update.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : null}

        <nav
          aria-label={config.navLabel}
          className="custom-scrollbar flex-1 overflow-y-auto overflow-x-hidden px-2 pb-4"
        >
          {navGroups.map((group) => (
            <div key={group.id} role="group" aria-label={group.label} className="flex flex-col gap-0.5">
              <GroupLabel collapsed={collapsed}>{group.label}</GroupLabel>
              {group.items.map((item) =>
                item.children?.length ? (
                  <NavSubmenu
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onClose}
                    onExpandRail={() => setCollapsed(false)}
                  />
                ) : (
                  <NavRow
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    icon={item.icon}
                    collapsed={collapsed}
                    // `match` rows are one page differing only by `?tab=`, so
                    // the active row is decided by the query, not the path.
                    active={
                      item.match
                        ? isPathActive(pathname, item.href) && accountTab === item.match
                        : isPathActive(pathname, item.href, item.exact)
                    }
                    onClick={onClose}
                    {...rowBadge(item)}
                  />
                ),
              )}
            </div>
          ))}
        </nav>

        <div
          className={cn(
            "flex shrink-0 items-center border-t",
            collapsed ? "flex-col gap-1 py-2" : "h-12 justify-between px-2",
          )}
        >
          <div className={cn("flex items-center gap-0.5", collapsed && "flex-col")}>
            <ThemeCycleButton side={collapsed ? "right" : "top"} />
            <HeaderLanguage />
          </div>
          {isDrawer ? null : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setCollapsed(!collapsed)}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-pressed={collapsed}
                >
                  {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side={collapsed ? "right" : "top"}>
                {collapsed ? "Expand sidebar" : "Collapse sidebar"}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </aside>

      <JumpToPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={paletteItems}
        variant={variant}
        canSwitchShell={canSwitchShell}
      />

      <ConfirmModal
        isOpen={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        onConfirm={() => {
          setShowUpdateModal(false);
          setIsUpdating(true);
        }}
        title={`Update ${APP_CONFIG.name}`}
        message="Show the install command? You can copy it and shut the server down to install manually."
        confirmText="Show command"
        variant="primary"
      />

      <ManualUpdateDialog
        open={isUpdating}
        installCmd={INSTALL_CMD}
        copied={Boolean(copied)}
        countdown={shutdownCountdown}
        onCopyAndShutdown={handleCopyAndShutdown}
        onCancel={() => {
          setIsUpdating(false);
          setShutdownCountdown(0);
        }}
      />

      <Dialog open={isDisconnected}>
        <DialogContent
          showCloseButton={false}
          // The server is gone; dismissing would only leave a dead page.
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="sm:max-w-sm"
        >
          <DialogHeader>
            <DialogTitle>Server disconnected</DialogTitle>
            <DialogDescription>
              The {APP_CONFIG.name} server has been stopped. Install the update, start it again, then reload.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => globalThis.location.reload()}>
              Reload page
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

Sidebar.propTypes = {
  variant: PropTypes.oneOf(["user", "admin"]),
  onClose: PropTypes.func,
};

function ManualUpdateDialog({ open, installCmd, copied, countdown, onCopyAndShutdown, onCancel }) {
  const isCountingDown = countdown > 0;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Once the shutdown countdown has started it can't be dismissed.
        if (!next && !isCountingDown) onCancel();
      }}
    >
      <DialogContent showCloseButton={!isCountingDown} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manual update</DialogTitle>
          <DialogDescription>
            Copy the install command, then shut the server down to update.
          </DialogDescription>
        </DialogHeader>
        <div className="terminal-block overflow-x-auto p-3">
          <span className="terminal-prompt">$ </span>
          {installCmd}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={isCountingDown}>
            Cancel
          </Button>
          <Button onClick={onCopyAndShutdown} disabled={isCountingDown}>
            {isCountingDown ? `Shutting down in ${countdown}s…` : copied ? "Copied" : "Copy & shut down"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ManualUpdateDialog.propTypes = {
  open: PropTypes.bool,
  installCmd: PropTypes.string,
  copied: PropTypes.bool,
  countdown: PropTypes.number,
  onCopyAndShutdown: PropTypes.func,
  onCancel: PropTypes.func,
};
