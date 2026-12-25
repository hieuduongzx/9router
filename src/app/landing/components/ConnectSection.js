"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import SegmentedControl from "@/shared/components/SegmentedControl";
import Section, { SectionHeading } from "./Section";

/** Lines flagged `true` are the ones a client has to change. */
const SNIPPETS = {
  claude: (url) => [
    [`export ANTHROPIC_BASE_URL=${url}`, true],
    ["export ANTHROPIC_AUTH_TOKEN=YOUR_ROUTER2K_KEY", true],
    ["export ANTHROPIC_MODEL=MODEL_FROM_THE_PRICE_LIST"],
    [""],
    ["claude"],
  ],
  codex: (url) => [
    ["# ~/.codex/config.toml"],
    [`model = "MODEL_FROM_THE_PRICE_LIST"`],
    [`model_provider = "router2k"`],
    [""],
    ["[model_providers.router2k]"],
    [`name = "Router2k"`],
    [`base_url = "${url}"`, true],
    [`wire_api = "responses"`],
    [""],
    ["[model_providers.router2k.http_headers]"],
    [`Authorization = "Bearer YOUR_ROUTER2K_KEY"`, true],
  ],
  python: (url) => [
    ["from openai import OpenAI"],
    [""],
    ["client = OpenAI("],
    [`    base_url="${url}",`, true],
    [`    api_key="YOUR_ROUTER2K_KEY",`, true],
    [")"],
    [""],
    ["reply = client.chat.completions.create("],
    [`    model="MODEL_FROM_THE_PRICE_LIST",`],
    [`    messages=[{"role": "user", "content": "Hello"}],`],
    [")"],
  ],
  node: (url) => [
    [`import OpenAI from "openai";`],
    [""],
    ["const client = new OpenAI({"],
    [`  baseURL: "${url}",`, true],
    [`  apiKey: process.env.ROUTER2K_KEY,`, true],
    ["});"],
    [""],
    ["const reply = await client.chat.completions.create({"],
    [`  model: "MODEL_FROM_THE_PRICE_LIST",`],
    [`  messages: [{ role: "user", content: "Hello" }],`],
    ["});"],
  ],
  curl: (url) => [
    [`curl "${url}/chat/completions" \\`, true],
    [`  -H "Authorization: Bearer $ROUTER2K_KEY" \\`, true],
    [`  -H "Content-Type: application/json" \\`],
    [`  -d '{`],
    [`    "model": "MODEL_FROM_THE_PRICE_LIST",`],
    [`    "messages": [{"role": "user", "content": "Hello"}]`],
    [`  }'`],
  ],
};

const ENDPOINTS = [
  ["Chat", "/chat/completions"],
  ["Anthropic Messages", "/messages"],
  ["Responses", "/responses"],
  ["Embeddings", "/embeddings"],
  ["Images", "/images/generations"],
  ["Speech", "/audio/speech"],
  ["Transcription", "/audio/transcriptions"],
];

export default function ConnectSection() {
  const [client, setClient] = useState("claude");
  const { baseUrl } = useGatewayBaseUrl();
  const { copied, copy } = useCopyToClipboard();
  const lines = SNIPPETS[client](baseUrl || "/v1");
  const text = lines.map(([line]) => line).join("\n");

  return (
    <Section id="connect" labelledBy="connect-title">
      <SectionHeading id="connect-title" title="Keep your client. Change two lines.">
        The gateway answers in the format your client expects, OpenAI or Anthropic, and translates to whichever provider serves the model.
      </SectionHeading>
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <SegmentedControl
              ariaLabel="Client"
              value={client}
              onChange={setClient}
              options={[
                { value: "claude", label: "Claude Code" },
                { value: "codex", label: "Codex" },
                { value: "python", label: "Python" },
                { value: "node", label: "Node.js" },
                { value: "curl", label: "cURL" },
              ]}
            />
            <button
              type="button"
              onClick={() => copy(text, "snippet")}
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >
              {copied === "snippet" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              {copied === "snippet" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre tabIndex={0} className="terminal-block min-h-[17rem] overflow-x-auto border py-5 leading-[1.75]">
            <code className="block w-max min-w-full">
              {lines.map(([line, changed], index) => (
                <span key={index} className={changed ? "block border-l-2 border-live bg-live/18 px-5 text-white" : "block border-l-2 border-transparent px-5 text-code-muted"}>
                  {line || " "}
                </span>
              ))}
            </code>
          </pre>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Endpoints</h3>
          <dl className="mt-2">
            {ENDPOINTS.map(([label, path]) => (
              <div key={path} className="flex items-baseline justify-between gap-4 border-b border-grid-line py-2.5">
                <dt className="text-sm">{label}</dt>
                <dd className="font-mono text-xs text-muted-foreground" data-i18n-skip="true">{path}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Section>
  );
}
