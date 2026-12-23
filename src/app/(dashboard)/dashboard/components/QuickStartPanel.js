"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { Check, Copy } from "lucide-react";

import LegacySelect from "@/shared/components/Select";
import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { isKeyExpired } from "@/shared/utils/keyLimits.js";
import { maskKey } from "./format";

const KEY_PLACEHOLDER = "<your-api-key>";
const MODEL_PLACEHOLDER = "<model-id>";

/**
 * Snippets per client. Each builder runs twice: with the masked key for the
 * screen and with the real key for the clipboard, so a live key is never
 * painted but a copied snippet still works as is.
 */
const SNIPPETS = [
  {
    id: "curl",
    label: "cURL",
    build: ({ baseUrl, key, model }) =>
      [
        `curl ${baseUrl}/chat/completions \\`,
        `  -H "Authorization: Bearer ${key}" \\`,
        '  -H "Content-Type: application/json" \\',
        `  -d '{"model": "${model}", "messages": [{"role": "user", "content": "Hello"}]}'`,
      ].join("\n"),
  },
  {
    id: "python",
    label: "Python",
    build: ({ baseUrl, key, model }) =>
      [
        "from openai import OpenAI",
        "",
        `client = OpenAI(base_url="${baseUrl}", api_key="${key}")`,
        "resp = client.chat.completions.create(",
        `    model="${model}",`,
        '    messages=[{"role": "user", "content": "Hello"}],',
        ")",
        "print(resp.choices[0].message.content)",
      ].join("\n"),
  },
  {
    id: "node",
    label: "Node.js",
    build: ({ baseUrl, key, model }) =>
      [
        'import OpenAI from "openai";',
        "",
        `const client = new OpenAI({ baseURL: "${baseUrl}", apiKey: "${key}" });`,
        "const resp = await client.chat.completions.create({",
        `  model: "${model}",`,
        '  messages: [{ role: "user", content: "Hello" }],',
        "});",
        "console.log(resp.choices[0].message.content);",
      ].join("\n"),
  },
  {
    id: "claude",
    label: "Claude Code",
    build: ({ baseUrl, key, model }) =>
      [
        `export ANTHROPIC_BASE_URL=${baseUrl}`,
        `export ANTHROPIC_AUTH_TOKEN=${key}`,
        `export ANTHROPIC_MODEL=${model}`,
        "claude",
      ].join("\n"),
  },
  {
    id: "shell",
    label: "Env vars",
    build: ({ baseUrl, key }) => `export OPENAI_BASE_URL=${baseUrl}\nexport OPENAI_API_KEY=${key}`,
  },
];

/** A key that would be accepted right now, so the snippet doesn't fail on arrival. */
function isUsable(key) {
  return key.isActive !== false && !isKeyExpired(key) && !key.limitStatus?.blocked;
}

function CopyIcon({ done }) {
  return done ? <Check aria-hidden /> : <Copy aria-hidden />;
}
CopyIcon.propTypes = { done: PropTypes.bool };

/**
 * Everything a client needs to call the gateway: base URL, a key, a model and
 * a snippet built from them. Home, the first-run steps and the endpoint page
 * all render this one component. It brings no card of its own.
 */
export default function QuickStartPanel({ keys = [], className }) {
  const { baseUrl } = useGatewayBaseUrl();
  const { models, loading: modelsLoading } = usePublishedModels();
  const { copied, copy } = useCopyToClipboard();
  const shellPath = useShellPath();
  const [keyId, setKeyId] = useState("");
  const [modelId, setModelId] = useState("");

  const usable = keys.filter(isUsable);
  const selectedKey = usable.find((key) => key.id === keyId) || usable[0] || null;

  // A restricted key can only call what it lists, so only offer those models.
  const access = selectedKey?.access;
  const allowed = access?.restricted ? new Set(access.allow.map((entry) => entry.toLowerCase())) : null;
  const callable = allowed ? models.filter((model) => allowed.has(model.id.toLowerCase())) : models;
  const selectedModel = callable.find((model) => model.id === modelId)?.id || callable[0]?.id || MODEL_PLACEHOLDER;

  const shown = { baseUrl, model: selectedModel, key: maskKey(selectedKey?.key) || KEY_PLACEHOLDER };
  const real = { ...shown, key: selectedKey?.key || KEY_PLACEHOLDER };

  return (
    <div className={cn("flex min-w-0 flex-col gap-5", className)}>
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-sm font-semibold leading-none">Base URL</span>
        <div className="flex h-9 items-center rounded-md bg-muted pl-3 pr-1">
          <code className="min-w-0 flex-1 truncate font-mono text-[13px]" data-i18n-skip="true">{baseUrl}</code>
          <Button variant="ghost" size="icon-xs" disabled={!baseUrl} onClick={() => copy(baseUrl, "url")} aria-label="Copy base URL" title="Copy base URL">
            <CopyIcon done={copied === "url"} />
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 gap-5 sm:grid-cols-2 sm:gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="connect-key">Key</Label>
          {usable.length ? (
            <div className="flex min-w-0 items-center gap-2">
              <LegacySelect
                id="connect-key"
                className="min-w-0 flex-1"
                value={selectedKey?.id || ""}
                onChange={(event) => setKeyId(event.target.value)}
                options={usable.map((key) => ({ value: key.id, label: key.name || maskKey(key.key) }))}
              />
              <Button variant="outline" size="icon" onClick={() => copy(selectedKey.key, "key")} aria-label="Copy key" title="Copy key">
                <CopyIcon done={copied === "key"} />
              </Button>
            </div>
          ) : (
            <Button asChild variant="outline" className="justify-start">
              <Link id="connect-key" href={shellPath("/dashboard/api-keys?new=1")}>
                {keys.length ? "No working key. Create one" : "Create a key"}
              </Link>
            </Button>
          )}
        </div>
        <LegacySelect
          id="connect-model"
          label="Model"
          className="min-w-0"
          disabled={!callable.length}
          value={callable.length ? selectedModel : ""}
          onChange={(event) => setModelId(event.target.value)}
          placeholder={modelsLoading ? "Loading models…" : "No model available"}
          options={callable.map((model) => ({ value: model.id, label: model.id }))}
        />
      </div>

      <Tabs defaultValue="curl" className="min-w-0 gap-3">
        <TabsList aria-label="Client">
          {SNIPPETS.map((snippet) => (
            <TabsTrigger key={snippet.id} value={snippet.id}>{snippet.label}</TabsTrigger>
          ))}
        </TabsList>
        {SNIPPETS.map((snippet) => (
          <TabsContent key={snippet.id} value={snippet.id} className="min-w-0">
            <div className="terminal-block relative">
              <pre className="min-h-32 overflow-x-auto py-3.5 pl-4 pr-14" data-i18n-skip="true" tabIndex={0}>
                <code>{snippet.build(shown)}</code>
              </pre>
              <button
                type="button"
                onClick={() => copy(snippet.build(real), snippet.id)}
                aria-label="Copy snippet with the full key"
                title="Copy snippet with the full key"
                className="absolute right-0 top-0 flex h-9 w-11 items-center justify-center rounded-[inherit] bg-[var(--code)] text-white/80 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 [&_svg]:size-4"
              >
                <CopyIcon done={copied === snippet.id} />
              </button>
            </div>
          </TabsContent>
        ))}
        {selectedKey ? (
          <p className="text-[13px] text-muted-foreground">The key is masked here. Copying the snippet includes the full key.</p>
        ) : null}
      </Tabs>
    </div>
  );
}

QuickStartPanel.propTypes = {
  keys: PropTypes.arrayOf(PropTypes.object),
  className: PropTypes.string,
};
