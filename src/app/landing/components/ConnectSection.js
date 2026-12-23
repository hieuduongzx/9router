"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useGatewayBaseUrl } from "@/shared/hooks/useGatewayBaseUrl";
import SegmentedControl from "@/shared/components/SegmentedControl";

/** Lines flagged `true` are the ones a client has to change. */
const SNIPPETS = {
  python: (url) => [
    ["from openai import OpenAI"],
    [""],
    ["client = OpenAI("],
    [`    base_url="${url}",`, true],
    [`    api_key="YOUR_ROUTER2K_KEY",`, true],
    [")"],
    [""],
    ["reply = client.chat.completions.create("],
    [`    model="MODEL_FROM_THE_RATE_LIST",`],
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
    [`  model: "MODEL_FROM_THE_RATE_LIST",`],
    [`  messages: [{ role: "user", content: "Hello" }],`],
    ["});"],
  ],
  curl: (url) => [
    [`curl "${url}/chat/completions" \\`, true],
    [`  -H "Authorization: Bearer $ROUTER2K_KEY" \\`, true],
    [`  -H "Content-Type: application/json" \\`],
    [`  -d '{`],
    [`    "model": "MODEL_FROM_THE_RATE_LIST",`],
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
  const [client, setClient] = useState("python");
  const { baseUrl } = useGatewayBaseUrl();
  const { copied, copy } = useCopyToClipboard();
  const lines = SNIPPETS[client](baseUrl || "/v1");
  const text = lines.map(([line]) => line).join("\n");

  return (
    <section id="connect" className="mx-auto w-full max-w-[1200px] scroll-mt-8 px-5 py-24 sm:px-8 sm:py-32">
      <h2 className="font-display max-w-[22ch] text-[clamp(1.875rem,3.4vw,2.75rem)] leading-[1.08]">Keep your client. Change two lines.</h2>
      <div className="mt-10 grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <SegmentedControl
              ariaLabel="Client"
              value={client}
              onChange={setClient}
              options={[
                { value: "python", label: "Python" },
                { value: "node", label: "Node.js" },
                { value: "curl", label: "cURL" },
              ]}
            />
            <button
              type="button"
              onClick={() => copy(text, "snippet")}
              className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >
              {copied === "snippet" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              {copied === "snippet" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="terminal-block min-h-[19.5rem] overflow-x-auto py-5 text-[13px] leading-[1.75]">
            <code className="block w-max min-w-full">
              {lines.map(([line, changed], index) => (
                <span key={index} className={changed ? "block bg-white/14 px-5 text-white" : "block px-5 text-code-muted"}>
                  {line || " "}
                </span>
              ))}
            </code>
          </pre>
        </div>
        <div>
          <p className="max-w-[42ch] text-pretty text-base text-muted-foreground">
            The gateway answers in the format your SDK already expects, OpenAI or Anthropic, and translates to whichever provider serves the model.
          </p>
          <dl className="mt-6">
            {ENDPOINTS.map(([label, path]) => (
              <div key={path} className="flex items-baseline justify-between gap-4 border-b py-2.5 last:border-b-0">
                <dt className="text-[15px] font-semibold">{label}</dt>
                <dd className="font-mono text-[13px] text-muted-foreground">{path}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
