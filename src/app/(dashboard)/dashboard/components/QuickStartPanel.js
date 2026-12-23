"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import PropTypes from "prop-types";
import { Check, ChevronDown, Copy, Rocket } from "lucide-react";

import { Card } from "@/shared/components/ui/card";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { APP_CONFIG } from "@/shared/constants/config";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import { cn } from "@/shared/utils/cn";

const KEY_PLACEHOLDER = "<your-api-key>";
const DEFAULT_MODEL = "<model-id>";

/** `r2k-abc…4f2a` → `r2k-••••••••4f2a`; never render the middle of a live key. */
function maskKey(key) {
  if (typeof key !== "string" || key.length < 8) return null;
  const dashAt = key.indexOf("-");
  const prefix = dashAt > 0 && dashAt <= 6 ? key.slice(0, dashAt + 1) : "";
  return `${prefix}${"•".repeat(12)}${key.slice(-4)}`;
}

/**
 * Snippets per client. Each builder runs twice: once with the masked key for
 * display, once with the real key for the clipboard, so the live key is never
 * painted on screen but a copied snippet still works as-is.
 */
const SNIPPETS = [
  {
    id: "shell",
    label: "Shell",
    build: (baseUrl, key) =>
      `export OPENAI_BASE_URL=${baseUrl}\nexport OPENAI_API_KEY=${key}`,
  },
  {
    id: "python",
    label: "Python",
    build: (baseUrl, key) =>
      [
        "from openai import OpenAI",
        "",
        `client = OpenAI(base_url="${baseUrl}", api_key="${key}")`,
        "resp = client.chat.completions.create(",
        `    model="${DEFAULT_MODEL}",`,
        '    messages=[{"role": "user", "content": "Hello"}],',
        ")",
        "print(resp.choices[0].message.content)",
      ].join("\n"),
  },
  {
    id: "node",
    label: "Node.js",
    build: (baseUrl, key) =>
      [
        'import OpenAI from "openai";',
        "",
        `const client = new OpenAI({ baseURL: "${baseUrl}", apiKey: "${key}" });`,
        "const resp = await client.chat.completions.create({",
        `  model: "${DEFAULT_MODEL}",`,
        '  messages: [{ role: "user", content: "Hello" }],',
        "});",
        "console.log(resp.choices[0].message.content);",
      ].join("\n"),
  },
  {
    id: "curl",
    label: "cURL",
    build: (baseUrl, key) =>
      [
        `curl ${baseUrl}/chat/completions \\`,
        `  -H "Authorization: Bearer ${key}" \\`,
        '  -H "Content-Type: application/json" \\',
        `  -d '{"model": "${DEFAULT_MODEL}", "messages": [{"role": "user", "content": "Hello"}]}'`,
      ].join("\n"),
  },
];

/* ---- Expanded/collapsed preference (localStorage, hydration-safe) ---- */
const STORAGE_KEY = "router2k.quickstart.expanded";
const prefListeners = new Set();

function readPref() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "1" ? "expanded" : value === "0" ? "collapsed" : "unset";
  } catch {
    return "unset";
  }
}

function writePref(expanded) {
  try {
    window.localStorage.setItem(STORAGE_KEY, expanded ? "1" : "0");
  } catch {
    // Private mode / blocked storage: the toggle still works for this view.
  }
  for (const listener of prefListeners) listener();
}

function subscribePref(listener) {
  prefListeners.add(listener);
  const onStorage = (event) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    prefListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const getServerPref = () => "unset";

/**
 * Onboarding strip for the gateway endpoint.
 *
 * A brand-new account (no keys, no traffic) sees it expanded as a 2-step
 * guide. Anyone already sending traffic gets a one-line bar so real telemetry
 * sits above the fold; an explicit expand/collapse is remembered per browser.
 */
export default function QuickStartPanel({ apiKey, isNewUser = false }) {
  const { baseUrl } = useGatewayBaseUrl();
  const { copied, copy } = useCopyToClipboard(1800);
  const pref = useSyncExternalStore(subscribePref, readPref, getServerPref);
  const [snippet, setSnippet] = useState("shell");

  const expanded = pref === "unset" ? isNewUser : pref === "expanded";
  const toggle = useCallback(() => writePref(!expanded), [expanded]);

  const displayKey = useMemo(() => maskKey(apiKey) || KEY_PLACEHOLDER, [apiKey]);
  const realKey = apiKey || KEY_PLACEHOLDER;
  const urlForSnippet = baseUrl || "http://localhost:20128/v1";
  const envBlock = SNIPPETS[0].build(urlForSnippet, realKey);

  if (!expanded) {
    return (
      <Card className="min-w-0 gap-0 py-0">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-5">
          <span className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight">
            <Rocket aria-hidden className="size-4 text-muted-foreground" />
            Quick start
          </span>
          <span className="hidden text-sm text-muted-foreground sm:inline">·</span>
          <code
            className="min-w-0 flex-1 truncate font-mono text-xs text-foreground"
            title={baseUrl}
          >
            {baseUrl || " "}
          </code>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => copy(baseUrl, "bar-url")}
              disabled={!baseUrl}
              aria-label="Copy base URL"
            >
              <CopyGlyph done={copied === "bar-url"} />
              <span className="hidden sm:inline">Endpoint</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => copy(envBlock, "bar-env")}
              aria-label="Copy environment variables"
            >
              <CopyGlyph done={copied === "bar-env"} />
              <span className="hidden sm:inline">Env vars</span>
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={toggle}
              aria-expanded={false}
            >
              Expand
              <ChevronDown aria-hidden />
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <Rocket aria-hidden className="size-4 text-muted-foreground" />
            Quick start
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Point any OpenAI-compatible SDK, CLI, or agent at {APP_CONFIG.name} in two steps.
          </p>
        </div>
        <Button
          variant="ghost"
          size="xs"
          onClick={toggle}
          aria-expanded
        >
          Collapse
          <ChevronDown aria-hidden className="rotate-180" />
        </Button>
      </div>

      <div className="grid min-w-0 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className="min-w-0 px-4 py-4 sm:px-5" aria-labelledby="qs-step-1">
          <StepLabel index={1} id="qs-step-1">Base URL</StepLabel>
          <div className="mt-3 flex items-center gap-2">
            <label className="sr-only" htmlFor="gateway-base-url">
              Base URL
            </label>
            <Input
              id="gateway-base-url"
              value={baseUrl}
              readOnly
              className="min-w-0 flex-1 font-mono text-sm"
            />
            <Button
              variant="outline"
              size="icon"
              onClick={() => copy(baseUrl, "base-url")}
              disabled={!baseUrl}
              aria-label="Copy base URL"
              title="Copy base URL"
            >
              <CopyGlyph done={copied === "base-url"} />
            </Button>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            OpenAI-compatible. Authenticate with a {APP_CONFIG.name} API key
            {apiKey ? (
              <>
                {" "}— using <span className="font-mono text-foreground">{displayKey}</span>.
              </>
            ) : (
              <> — create one under API Keys first.</>
            )}
          </p>
        </section>

        <section
          className="min-w-0 border-t px-4 py-4 sm:px-5 lg:border-l lg:border-t-0"
          aria-labelledby="qs-step-2"
        >
          <Tabs value={snippet} onValueChange={setSnippet} className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StepLabel index={2} id="qs-step-2">Send a request</StepLabel>
              <div className="flex items-center gap-2">
                <TabsList className="h-8">
                  {SNIPPETS.map((item) => (
                    <TabsTrigger key={item.id} value={item.id} className="px-2 text-xs">
                      {item.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
            </div>
            {SNIPPETS.map((item) => {
              const shown = item.build(urlForSnippet, displayKey);
              const real = item.build(urlForSnippet, realKey);
              return (
                <TabsContent key={item.id} value={item.id} className="mt-0">
                  <div className="relative">
                    <pre className="terminal-block custom-scrollbar max-h-56 overflow-auto px-3.5 py-3 pr-12">
                      <code className="block whitespace-pre">{shown}</code>
                    </pre>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => copy(real, `snippet-${item.id}`)}
                      aria-label={`Copy ${item.label} snippet`}
                      title="Copy (includes your key)"
                      className={cn(
                        "absolute right-2 top-2 text-[oklch(0.75_0.01_260)] hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <CopyGlyph done={copied === `snippet-${item.id}`} />
                    </Button>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </section>
      </div>
    </Card>
  );
}

function CopyGlyph({ done }) {
  return done ? <Check aria-hidden className="text-success" /> : <Copy aria-hidden />;
}

CopyGlyph.propTypes = { done: PropTypes.bool };

function StepLabel({ index, id, children }) {
  return (
    <h3 id={id} className="flex items-center gap-2 text-sm font-semibold tracking-tight">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-md border bg-muted font-mono text-[11px] font-semibold text-muted-foreground">
        {index}
      </span>
      {children}
    </h3>
  );
}

StepLabel.propTypes = {
  index: PropTypes.number.isRequired,
  id: PropTypes.string,
  children: PropTypes.node,
};

QuickStartPanel.propTypes = {
  apiKey: PropTypes.string,
  isNewUser: PropTypes.bool,
};
