import {
  Activity,
  AudioLines,
  Boxes,
  Braces,
  Brush,
  ChartColumn,
  Coins,
  Brain,
  Film,
  Gauge,
  GitFork,
  Globe,
  House,
  Images,
  KeyRound,
  Languages,
  MessagesSquare,
  Mic,
  Network,
  Puzzle,
  ScrollText,
  Server,
  Settings,
  Terminal,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";

import { MEDIA_PROVIDER_KINDS } from "@/shared/constants/providers";

/**
 * Single source of truth for both shells. Both rails and the
 * Ctrl+K palette all read these groups, so a route can't be reachable from one
 * and missing from another.
 *
 * Item fields:
 *   `exact`              match only this route, not its children
 *   `requiresTranslator` hide unless the translator setting is on
 *   `children`           renders as a collapsible submenu (admin rail)
 *   `badge`              live status badge ("providerHealth": connections in error)
 *   `tab` / `short`      shown in the phone tab bar / its label there
 */

const MEDIA_ICONS = {
  embedding: Braces,
  image: Brush,
  video: Film,
  tts: AudioLines,
  stt: Mic,
  systemone: Brain,
};

/** Kinds with a finished management screen — the rest are API-only for now. */
const VISIBLE_MEDIA_KINDS = ["embedding", "image", "video", "tts", "stt", "systemone"];

/**
 * Web fetch and web search share one screen, so the rail shows one row instead
 * of two that lead to the same place.
 */
function mediaChildren(base) {
  const kinds = MEDIA_PROVIDER_KINDS.filter((kind) => VISIBLE_MEDIA_KINDS.includes(kind.id)).map(
    (kind) => ({
      href: `${base}/media-providers/${kind.id}`,
      label: kind.label,
      icon: MEDIA_ICONS[kind.id] || Images,
    }),
  );
  return [
    ...kinds,
    { href: `${base}/media-providers/web`, label: "Web search & fetch", icon: Globe },
  ];
}

/** The account holder's rail. `tab: true` rows also sit in the phone tab bar. */
export const DASHBOARD_NAV_GROUPS = [
  {
    id: "main",
    label: "Dashboard",
    items: [
      { href: "/dashboard", label: "Home", icon: House, exact: true, tab: true },
      { href: "/dashboard/playground", label: "Playground", short: "Try", icon: MessagesSquare, tab: true },
      { href: "/dashboard/usage", label: "Usage", icon: ChartColumn, tab: true },
      { href: "/dashboard/logs", label: "Logs", icon: ScrollText },
      { href: "/dashboard/api-keys", label: "API keys", short: "Keys", icon: KeyRound, tab: true },
      { href: "/dashboard/models", label: "Models", icon: Boxes },
      { href: "/dashboard/token-saver", label: "Token saver", icon: Coins },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [
      { href: "/dashboard/billing", label: "Billing", icon: Wallet, tab: true },
      { href: "/dashboard/account", label: "Settings", icon: Settings },
    ],
  },
  {
    id: "public",
    label: "Public pages",
    items: [
      { href: "/ranking", label: "Model ranking", icon: Trophy },
      { href: "/models", label: "Public catalog", icon: Globe },
    ],
  },
];

export const ADMIN_NAV_GROUPS = [
  {
    id: "operate",
    label: "Operate",
    items: [
      { href: "/admin", label: "Overview", icon: House, exact: true },
      { href: "/admin/activity", label: "Activity", icon: Activity },
      { href: "/admin/users", label: "Accounts", icon: Users },
      { href: "/admin/quota", label: "Quota", icon: Gauge },
    ],
  },
  {
    id: "supply",
    label: "Supply",
    items: [
      { href: "/admin/providers", label: "Providers", icon: Server, badge: "providerHealth" },
      { href: "/admin/router", label: "Model routes", icon: GitFork },
      { href: "/admin/models", label: "Models", icon: Boxes },
      {
        href: "/admin/media-providers",
        label: "Media providers",
        icon: Images,
        children: mediaChildren("/admin"),
      },
      { href: "/admin/proxy-pools", label: "Proxy pools", icon: Network },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    items: [
      { href: "/admin/basic-chat", label: "Playground", icon: MessagesSquare },
      { href: "/admin/cli-tools", label: "CLI tools", icon: Terminal },
      { href: "/admin/token-saver", label: "Token saver", icon: Coins },
      { href: "/admin/skills", label: "Skills", icon: Puzzle },
      { href: "/admin/translator", label: "Translator", icon: Languages, requiresTranslator: true },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      { href: "/admin/console-log", label: "Console log", icon: ScrollText },
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

/** Rows visible to the current viewer — the one place gating is decided. */
export function visibleNavItems(items, { isAdmin, enableTranslator } = {}) {
  return items.filter((item) => {
    if (item.admin && !isAdmin) return false;
    if (item.requiresTranslator && !enableTranslator) return false;
    return true;
  });
}

/** Strip the query so a `?tab=` row still matches its own pathname. */
export function isPathActive(pathname, href, exact = false) {
  const base = href.split("?")[0];
  if (exact) return pathname === base || pathname === `${base}/`;
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Flatten groups into the ⌘K palette's row shape, submenus included. */
export function flattenNavForPalette(groups) {
  return groups.flatMap((group) =>
    group.items.flatMap((item) => {
      const self = { href: item.href, label: item.label, group: group.label, icon: item.icon };
      if (!item.children?.length) return [self];
      // A parent with children is a disclosure, not a destination, so only the
      // children are listed — jumping to the parent href would 404.
      return item.children.map((child) => ({
        href: child.href,
        label: child.label,
        group: item.label,
        icon: child.icon,
      }));
    }),
  );
}
