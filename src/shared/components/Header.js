"use client";

import { usePathname } from "next/navigation";
import PropTypes from "prop-types";
import { Check, Copy, Menu, Search, X } from "lucide-react";

import ProviderIcon from "./ProviderIcon";
import AccountMenu from "./AccountMenu";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Separator } from "./ui/separator";
import { Skeleton } from "./ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./ui/breadcrumb";
import { useHeaderSearchStore } from "@/store/headerSearchStore";
import { notify } from "@/store/notificationStore";
import { getPageMeta } from "@/shared/constants/pageMeta";
import { translate } from "@/i18n/runtime";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";

/**
 * Shell header: a solid bar (no blur — DESIGN.md) with the route title or
 * breadcrumbs, the optional per-page search, the gateway endpoint pill, and the
 * identity menu. It carries no shell switch; that lives only in AccountMenu.
 */
export default function Header({ onMenuClick, showMenuButton = true, variant = "user" }) {
  const pathname = usePathname();
  const { status: authStatus, account } = useAuthStatus();

  const { title, description, breadcrumbs } = getPageMeta(pathname);

  const handleLogout = async () => {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (res.ok) window.location.assign("/login");
    } catch {
      notify.error("Could not sign out. Try again.");
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 lg:px-6">
      {showMenuButton ? (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="shrink-0 lg:hidden"
        >
          <Menu />
        </Button>
      ) : null}

      <div className="flex min-w-0 flex-1 items-center gap-3">
        {breadcrumbs.length > 0 ? (
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">
              {breadcrumbs.map((crumb, index) => {
                const last = index === breadcrumbs.length - 1;
                return (
                  <BreadcrumbItem key={`${crumb.label}-${crumb.href || "current"}`}>
                    {index > 0 ? <BreadcrumbSeparator className="mr-1.5 hidden sm:inline-flex" /> : null}
                    {crumb.href && !last ? (
                      <BreadcrumbLink href={crumb.href} className="hidden sm:inline">
                        {translate(crumb.label)}
                      </BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage className="flex min-w-0 items-center gap-2">
                        {crumb.image ? (
                          <ProviderIcon
                            src={crumb.image}
                            alt={crumb.label}
                            size={18}
                            className="size-[18px] rounded object-contain"
                            fallbackText={crumb.label.slice(0, 2).toUpperCase()}
                          />
                        ) : null}
                        <span className="truncate font-semibold">{translate(crumb.label)}</span>
                      </BreadcrumbPage>
                    )}
                  </BreadcrumbItem>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>
        ) : title ? (
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 className="shrink-0 truncate font-semibold tracking-tight lg:text-[17px]">{translate(title)}</h1>
            {description ? (
              <p className="hidden truncate text-sm text-muted-foreground xl:block">
                {translate(description)}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <HeaderSearch />
        <GatewayPill />
        {authStatus === "loading" ? (
          // Hold the identity slot at its loaded size so the header doesn't
          // shift when /api/auth/status resolves.
          <>
            <Separator orientation="vertical" className="mx-0.5 h-6" />
            <span aria-hidden className="flex h-9 items-center gap-2 px-1">
              <Skeleton className="size-7 rounded-full" />
              <span className="hidden flex-col gap-1 sm:flex">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-2.5 w-14" />
              </span>
            </span>
            <span className="sr-only" role="status">Loading account</span>
          </>
        ) : account?.displayName ? (
          <>
            <Separator orientation="vertical" className="mx-0.5 h-6" />
            <AccountMenu
              displayName={account.displayName}
              role={account.role}
              creditCents={account.creditCents}
              variant={variant}
              onLogout={handleLogout}
            />
          </>
        ) : null}
      </div>
    </header>
  );
}

Header.propTypes = {
  onMenuClick: PropTypes.func,
  showMenuButton: PropTypes.bool,
  variant: PropTypes.oneOf(["user", "admin"]),
};

/**
 * Compact endpoint pill (desktop only): the local `/v1` base URL clients point
 * at, one click to copy. It reinforces "this is your gateway" on every screen.
 * The dot only claims what is true — this page was served by the gateway, so
 * it is reachable from this browser.
 */
function GatewayPill() {
  const { baseUrl, display } = useGatewayBaseUrl();
  const { copied, copy } = useCopyToClipboard(1600);
  if (!baseUrl) return <span aria-hidden className="hidden h-8 w-44 md:block" />;
  const isCopied = copied === "gateway";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => copy(baseUrl, "gateway")}
          aria-label={isCopied ? "Gateway base URL copied" : `Copy gateway base URL ${baseUrl}`}
          className="group hidden h-8 max-w-64 items-center gap-2 rounded-md border border-input bg-card px-2.5 text-muted-foreground outline-none transition-colors duration-150 ease-snappy hover:border-foreground/20 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:inline-flex"
        >
          <span aria-hidden className="relative flex size-1.5 shrink-0">
            <span className="absolute inset-0 rounded-full bg-success" />
          </span>
          <span className="min-w-0 truncate font-mono text-xs text-foreground">{display}</span>
          {isCopied ? (
            <Check aria-hidden className="size-3.5 shrink-0 text-success" />
          ) : (
            <Copy aria-hidden className="size-3.5 shrink-0" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {isCopied ? "Copied" : "Gateway base URL · click to copy"}
      </TooltipContent>
    </Tooltip>
  );
}

/** Search box for pages that register one; hidden otherwise. */
function HeaderSearch() {
  const visible = useHeaderSearchStore((s) => s.visible);
  const query = useHeaderSearchStore((s) => s.query);
  const placeholder = useHeaderSearchStore((s) => s.placeholder);
  const setQuery = useHeaderSearchStore((s) => s.setQuery);

  if (!visible) return null;

  return (
    <div className="relative w-[150px] sm:w-[220px] xl:w-[280px]">
      <Search
        aria-hidden
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder || "Search"}
        className="h-8 pl-8 pr-8 text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {query ? (
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => setQuery("")}
          aria-label="Clear search"
          className="absolute right-0.5 top-1/2 -translate-y-1/2"
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}
