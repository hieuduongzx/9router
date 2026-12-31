"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Loader2, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { MONACO_VS_PATH } from "@/shared/constants/monaco";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useTheme } from "@/shared/hooks/useTheme";
import { cn } from "@/shared/utils/cn";

const Editor = dynamic(
  () => import("@monaco-editor/react").then((mod) => {
    mod.loader.config({ paths: { vs: MONACO_VS_PATH } });
    return mod.default;
  }),
  { ssr: false }
);

// 7 steps matching requestLogger files exactly
const STEPS = [
  { id: 1, label: "Client request", file: "1_req_client.json", lang: "json", desc: "What the client sent" },
  { id: 2, label: "Source body", file: "2_req_source.json", lang: "json", desc: "The body after the first clean-up" },
  { id: 3, label: "OpenAI request", file: "3_req_openai.json", lang: "json", desc: "Translated to the shared OpenAI format" },
  { id: 4, label: "Provider request", file: "4_req_target.json", lang: "json", desc: "Address, headers and body in the provider's format" },
  { id: 5, label: "Provider response", file: "5_res_provider.txt", lang: "text", desc: "The raw stream that came back" },
  { id: 6, label: "OpenAI response", file: "6_res_openai.txt", lang: "text", desc: "The response in the shared OpenAI format" },
  { id: 7, label: "Client response", file: "7_res_client.txt", lang: "text", desc: "What the client received" },
];

/** A small Claude request with a tool: the parts that change most on the way to another format. */
const EXAMPLE_REQUEST = JSON.stringify({
  model: "openai/gpt-5.5",
  max_tokens: 256,
  stream: true,
  system: "You are a concise assistant.",
  messages: [{ role: "user", content: [{ type: "text", text: "What is the weather in Hanoi?" }] }],
  tools: [{
    name: "get_weather",
    description: "Current weather for a city",
    input_schema: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
  }],
}, null, 2);

const EDITOR_OPTIONS = {
  minimap: { enabled: false },
  fontSize: 13,
  lineNumbers: "on",
  scrollBeyondLastLine: false,
  wordWrap: "on",
  automaticLayout: true,
};

const postJson = (url, body) => fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const saveFile = (file, content) => postJson("/api/translator/save", { file, content }).catch(() => {});

export default function TranslatorPage() {
  const { isDark } = useTheme();
  const { copied, copy } = useCopyToClipboard();
  const [contents, setContents] = useState({});
  const [openStep, setOpenStep] = useState(1);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  // Detected from step 1: { provider, model, sourceFormat, targetFormat }
  const [meta, setMeta] = useState(null);

  const setContent = (id, value) => setContents((prev) => ({ ...prev, [id]: value }));

  const run = async (key, stepId, task) => {
    setBusy(key);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError({ stepId, text: err instanceof SyntaxError ? `This is not valid JSON: ${err.message}` : err.message });
    } finally {
      setBusy("");
    }
  };

  const translate = async (step, body) => {
    const res = await postJson("/api/translator/translate", { step, body });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "The translation failed");
    return data.result;
  };

  const detectMeta = async (rawContent) => {
    const result = await translate(1, JSON.parse(rawContent));
    setMeta(result);
    return result;
  };

  const handleLoad = (step) => run(`load-${step.id}`, step.id, async () => {
    const res = await fetch(`/api/translator/load?file=${step.file}`);
    if (res.status === 404) throw new Error("Nothing is recorded for this step yet. Start Router2k with ENABLE_REQUEST_LOGS=true, then send a request.");
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "The recording could not be read");
    setContent(step.id, data.content);
    if (step.id === 1) await detectMeta(data.content).catch(() => {});
  });

  // Step 1 to step 3: source format to the OpenAI pivot format
  const handleToOpenAI = () => run("convert-1", 1, async () => {
    const raw = contents[1];
    const body = JSON.parse(raw);
    saveFile("1_req_client.json", raw);
    const source = JSON.stringify({ timestamp: new Date().toISOString(), headers: {}, body: body.body || body }, null, 2);
    saveFile("2_req_source.json", source);
    setContent(2, source);
    // A pasted request was never loaded from a file, so detect its provider here too.
    await detectMeta(raw);
    const result = await translate(2, body);
    setContent(3, JSON.stringify(result.body, null, 2));
    setOpenStep(3);
  });

  // Step 3 to step 4: OpenAI format to the provider's, with URL and headers
  const handleToTarget = () => run("convert-3", 3, async () => {
    const raw = contents[3];
    const openaiBody = JSON.parse(raw);
    saveFile("3_req_openai.json", raw);
    const result = await translate(3, { ...openaiBody, provider: meta?.provider, model: meta?.model });
    // Embed provider + model so Send works even without meta
    setContent(4, JSON.stringify({ ...result, provider: meta?.provider, model: meta?.model }, null, 2));
    setOpenStep(4);
  });

  // Step 4 to step 5: send to the provider through its executor
  const handleSend = () => run("convert-4", 4, async () => {
    const raw = contents[4];
    const step4 = JSON.parse(raw);
    saveFile("4_req_target.json", raw);
    const provider = step4.provider || meta?.provider;
    const model = step4.model || meta?.model;
    if (!provider || !model) throw new Error("The provider or model is missing. Convert the client request in step 1 first.");

    const res = await postJson("/api/translator/send", { provider, model, body: step4.body || step4 });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(data.error || "The provider refused the request");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      full += decoder.decode(value, { stream: true });
    }
    setContent(5, full);
    setOpenStep(5);
    await saveFile("5_res_provider.txt", full);
  });

  const handleFormat = (id) => run(`format-${id}`, id, async () => {
    setContent(id, JSON.stringify(JSON.parse(contents[id]), null, 2));
  });

  const actions = {
    1: { label: "Convert to OpenAI", onClick: handleToOpenAI },
    3: { label: "Convert for the provider", onClick: handleToTarget },
    4: { label: "Send to the provider", onClick: handleSend },
  };

  return (
    <div className="grid min-w-0 gap-6">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Paste a request in step 1, load the last one recorded or start from the example, then follow it through each conversion. You can edit any step before moving on.
      </p>

      {meta ? (
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-y py-4 lg:grid-cols-4">
          {[
            ["Client format", meta.sourceFormat],
            ["Provider format", meta.targetFormat],
            ["Provider", meta.provider],
            ["Model", meta.model],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 break-words text-sm font-semibold" data-i18n-skip="true">{value || "–"}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <ol className="divide-y overflow-hidden rounded-lg border bg-card">
        {STEPS.map((step) => {
          const open = openStep === step.id;
          const content = contents[step.id] || "";
          const action = actions[step.id];
          const panelId = `translator-step-${step.id}`;
          return (
            <li key={step.id}>
              <h2>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setOpenStep(open ? null : step.id)}
                  className="flex min-h-14 w-full items-center gap-4 px-5 py-3 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-6"
                >
                  <span className="w-4 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{step.id}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{step.label}</span>
                    <span className="block text-sm text-muted-foreground">{step.desc}</span>
                  </span>
                  {content ? <span className="text-sm text-muted-foreground max-sm:hidden">{content.length.toLocaleString()} characters</span> : null}
                  <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                </button>
              </h2>
              {open ? (
                <div id={panelId} className="grid gap-3 px-5 pb-5 sm:px-6">
                  {step.id === 4 ? (
                    <Alert variant="warning" role="note">
                      <TriangleAlert aria-hidden />
                      <AlertDescription>Keys and tokens are hidden here. The body can still hold your own text, so check it before you share it.</AlertDescription>
                    </Alert>
                  ) : null}
                  <div className="overflow-hidden rounded-lg border">
                    <Editor
                      height={content ? "400px" : "200px"}
                      language={step.lang === "json" ? "json" : "plaintext"}
                      value={content}
                      onChange={(value) => setContent(step.id, value || "")}
                      theme={isDark ? "vs-dark" : "light"}
                      options={EDITOR_OPTIONS}
                      loading={<span className="text-sm text-muted-foreground">Loading the editor</span>}
                    />
                  </div>
                  {error?.stepId === step.id ? (
                    <Alert variant="destructive"><AlertDescription className="break-words">{error.text}</AlertDescription></Alert>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    {action ? (
                      <Button type="button" onClick={action.onClick} disabled={!content.trim() || Boolean(busy)}>
                        {busy === `convert-${step.id}` ? <Loader2 aria-hidden className="animate-spin" /> : null}
                        <span>{action.label}</span>
                      </Button>
                    ) : null}
                    <Button type="button" variant="outline" onClick={() => handleLoad(step)} disabled={Boolean(busy)}>
                      {busy === `load-${step.id}` ? <Loader2 aria-hidden className="animate-spin" /> : null}
                      <span>Load last recorded</span>
                    </Button>
                    {step.id === 1 && !content ? (
                      <Button type="button" variant="outline" onClick={() => setContent(1, EXAMPLE_REQUEST)} disabled={Boolean(busy)}>Use an example</Button>
                    ) : null}
                    {step.lang === "json" ? (
                      <Button type="button" variant="ghost" onClick={() => handleFormat(step.id)} disabled={!content.trim() || Boolean(busy)}>Format</Button>
                    ) : null}
                    <Button type="button" variant="ghost" onClick={() => copy(content, panelId)} disabled={!content}>
                      {copied === panelId ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
