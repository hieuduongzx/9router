import { MEDIA_PROVIDER_KINDS, AI_PROVIDERS, isOpenAICompatibleProvider, isAnthropicCompatibleProvider } from "@/shared/constants/providers";
import { CLI_TOOLS } from "@/shared/constants/cliTools";
import { getProviderIconSrc } from "@/shared/utils/providerIcon";

/**
 * Page title, description and breadcrumb trail for a dashboard route.
 *
 * The shell prints these (see `shell/PageTitle`), so pages have no heading of their
 * own. Dynamic patterns are matched before the static table.
 *
 * Patterns are matched against the path with the `/dashboard` or `/admin` prefix
 * stripped, because the admin route group re-exports the same pages.
 */

/** Static routes, keyed by the prefix-stripped path. */
const STATIC_ROUTES = {
  "": { title: "Home", quiet: true },
  "/activity": { title: "Activity", description: "What is failing, how fast requests are, and where they go" },
  "/api-keys": { title: "API keys", description: "One key per app, with its own limit and models" },
  "/account": { title: "Settings", description: "Your profile and how you sign in" },
  "/billing": { title: "Billing", description: "Your balance, top-ups and every change to it" },
  "/playground": { title: "Playground" },
  "/logs": { title: "Logs", description: "Every request on your keys, with its tokens, cost and latency" },
  "/basic-chat": { title: "Chat", description: "Send a request through the gateway and inspect it" },
  "/cli-tools": { title: "CLI tools", description: "Point a coding CLI at this gateway" },
  "/combos": { title: "Model routes", description: "Names that clients call, and the models behind each one" },
  // Admin rail serves the same page from /admin/router.
  "/router": { title: "Model routes", description: "Names that clients call, the models behind each one, and their price" },
  "/console-log": { title: "Console log", description: "Live server console output" },
  "/endpoint": { title: "Endpoint", description: "Base URL and credentials for clients" },
  "/media-providers": { title: "Media providers", description: "Embedding, image, audio, and video providers" },
  "/media-providers/web": { title: "Web search & fetch", description: "Providers that read the live web" },
  "/mitm": { title: "MITM proxy", description: "Intercept CLI tool traffic and route it here" },
  "/models": { title: "Models", description: "Models you can call and what they cost" },
  "/providers": { title: "Providers", description: "Connect the services Router2k sends requests to" },
  "/providers/new": {
    title: "Add provider",
    description: "Connect an upstream by OAuth or API key",
    breadcrumbs: [{ label: "Providers", href: "/providers" }, { label: "Add" }],
  },
  "/proxy-pools": { title: "Proxy pools", description: "Outbound addresses that accounts can be sent through" },
  "/pxpipe": { title: "PXPIPE", description: "Prompt compression service and savings" },
  "/quota": { title: "Quota", description: "Which upstream accounts are running out, and when they reset" },
  "/settings": { title: "Settings", description: "Sign-in, routing, network, data and the server itself" },
  "/settings/pricing": {
    title: "Pricing",
    description: "What each model costs per million tokens",
    breadcrumbs: [{ label: "Settings", href: "/settings" }, { label: "Pricing" }],
  },
  "/skills": { title: "Agent skills", description: "Copy a link and paste it to your AI. Nothing to install." },
  "/token-saver": { title: "Token saver", description: "Compress prompts and results to cut tokens" },
  "/translator": { title: "Translator", description: "Debug translation between request formats" },
  "/usage": { title: "Usage", description: "What you spent, on which model, with which key" },
  "/users": { title: "Accounts", description: "Who can use this server, what they have left and what they spend" },
};

/**
 * Dynamic routes. Each entry gets the regex match and the route prefix, and
 * returns the same shape as a static entry. Ordered most specific first.
 */
/** Custom providers have generated ids; the page itself shows the name the admin gave. */
function customProviderName(id) {
  if (isOpenAICompatibleProvider(id)) return "OpenAI-compatible provider";
  if (isAnthropicCompatibleProvider(id)) return "Anthropic-compatible provider";
  return id;
}

const KIND_DESCRIPTIONS = {
  embedding: "Providers that turn text into vectors",
  image: "Providers that draw images from a prompt",
  imageToText: "Providers that describe or read an image",
  tts: "Providers that read text aloud",
  stt: "Providers that write down speech",
  video: "Providers that make video from a prompt",
  music: "Providers that make music from a prompt",
  systemone: "Providers that serve System One models",
};

const DYNAMIC_ROUTES = [
  {
    // /media-providers/[kind]/[id]
    pattern: /^\/media-providers\/([^/]+)\/([^/]+)$/,
    resolve: ([, kindId, providerId], prefix) => {
      if (kindId === "combo") return null;
      const kind = MEDIA_PROVIDER_KINDS.find((k) => k.id === kindId);
      const provider = AI_PROVIDERS[providerId];
      return {
        title: provider?.name || "Custom provider",
        breadcrumbs: [
          { label: kind?.label || kindId, href: `${prefix}/media-providers/${kindId}` },
          { label: provider?.name || "Custom provider", image: getProviderIconSrc(providerId) },
        ],
      };
    },
  },
  {
    // /media-providers/combo/[id]
    pattern: /^\/media-providers\/combo\/([^/]+)$/,
    resolve: (_match, prefix) => ({
      title: "Media combo",
      description: "Fallback order across media providers",
      breadcrumbs: [
        { label: "Media providers", href: `${prefix}/media-providers/embedding` },
        { label: "Combo" },
      ],
    }),
  },
  {
    // /media-providers/[kind]
    pattern: /^\/media-providers\/([^/]+)$/,
    resolve: ([, kindId]) => {
      if (kindId === "web" || kindId === "combo") return null;
      const kind = MEDIA_PROVIDER_KINDS.find((k) => k.id === kindId);
      return {
        title: kind?.label || kindId,
        description: KIND_DESCRIPTIONS[kindId] || "",
      };
    },
  },
  {
    // /providers/[id]
    pattern: /^\/providers\/([^/]+)$/,
    resolve: ([, providerId], prefix) => {
      if (providerId === "new") return null;
      const info = AI_PROVIDERS[providerId];
      const name = info?.name || customProviderName(providerId);
      return {
        title: name,
        breadcrumbs: [
          { label: "Providers", href: `${prefix}/providers` },
          { label: name, image: getProviderIconSrc(info?.id || providerId) },
        ],
      };
    },
  },
  {
    // /users/[id]
    pattern: /^\/users\/([^/]+)$/,
    resolve: (_match, prefix) => ({
      title: "Account detail",
      description: "Balance, keys, usage and access for one account",
      breadcrumbs: [{ label: "Accounts", href: `${prefix}/users` }, { label: "Detail" }],
    }),
  },
  {
    // /cli-tools/[toolId]
    pattern: /^\/cli-tools\/([^/]+)$/,
    resolve: ([, toolId], prefix) => ({
      title: CLI_TOOLS[toolId]?.name || toolId,
      titleIsName: true,
      description: "Configure this tool to route through the gateway",
      breadcrumbs: [{ label: "CLI tools", href: `${prefix}/cli-tools` }, { label: CLI_TOOLS[toolId]?.name || toolId }],
    }),
  },
];

const ADMIN_HOME = { title: "Overview", description: "What needs attention, then traffic and spend across all accounts" };

const EMPTY = { title: "", description: "", breadcrumbs: [] };

/** Split `/admin/providers/x` into its shell prefix and the route below it. */
function splitPath(pathname) {
  for (const prefix of ["/dashboard", "/admin"]) {
    if (pathname === prefix) return { prefix, route: "" };
    if (pathname.startsWith(`${prefix}/`)) {
      return { prefix, route: pathname.slice(prefix.length).replace(/\/$/, "") };
    }
  }
  return { prefix: "", route: pathname.replace(/\/$/, "") };
}

/** Breadcrumb hrefs in the table are prefix-relative; make them absolute. */
function withPrefix(breadcrumbs, prefix) {
  if (!breadcrumbs?.length) return [];
  return breadcrumbs.map((crumb) =>
    crumb.href?.startsWith("/") && !crumb.href.startsWith(prefix)
      ? { ...crumb, href: `${prefix}${crumb.href}` }
      : crumb,
  );
}

export function getPageMeta(pathname) {
  if (!pathname) return EMPTY;
  const { prefix, route } = splitPath(pathname);

  for (const { pattern, resolve } of DYNAMIC_ROUTES) {
    const match = route.match(pattern);
    if (!match) continue;
    const meta = resolve(match, prefix);
    if (meta) {
      return {
        title: meta.title || "",
        // A product name such as "Continue" must not be translated.
        titleIsName: Boolean(meta.titleIsName),
        description: meta.description || "",
        breadcrumbs: withPrefix(meta.breadcrumbs, prefix),
      };
    }
  }

  // The two shells share every route but this one: their front pages differ.
  const meta = route === "" && prefix === "/admin" ? ADMIN_HOME : STATIC_ROUTES[route];
  if (!meta) return EMPTY;
  return {
    title: meta.title || "",
    // The page opens with its own content; the heading is kept for screen readers.
    quiet: Boolean(meta.quiet),
    description: meta.description || "",
    breadcrumbs: withPrefix(meta.breadcrumbs, prefix),
  };
}
