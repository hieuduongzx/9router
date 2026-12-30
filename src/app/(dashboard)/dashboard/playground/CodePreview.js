"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CodeXml, Copy, Download, Terminal, WrapText } from "lucide-react";

import SegmentedControl from "@/shared/components/SegmentedControl";
import Select from "@/shared/components/Select";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/components/ui/dialog";
import { Switch } from "@/shared/components/ui/switch";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import { buildCodeExample, CODE_LANGUAGES } from "./codeExamples";

const ENDPOINTS = [
  { value: "images", label: "Images API" },
  { value: "chat", label: "Chat Completions" },
];
const codeButton = "text-code-foreground hover:bg-white/10 hover:text-white focus-visible:ring-white/60";

// Only highlight the strings and keywords used in our templates. React renders
// the user's text literally, even for prompts containing HTML or code fences.
const TOKENS = /("(?:[^"\\]|\\.)*"|'[^']*'|\b(?:import|from|if|else|for|in|or|as|const|new|let|await|True|None|true|curl)\b)/g;
function CodeLines({ code, wrap }) {
  const lines = code.split("\n");
  return (
    <pre tabIndex={0} aria-label="Code example" data-i18n-skip="true"
      className={cn("min-h-0 flex-1 overflow-auto overscroll-contain py-4 pr-4 pl-12 font-mono text-[12.5px] leading-[1.7] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50",
        wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre")}>
      {/* Inline spans preserve exactly one newline when selecting text manually. */}
      <code>{lines.map((line, i) => (
        <span key={i} data-line={i + 1}
          className="before:-ml-10 before:mr-3 before:inline-block before:w-7 before:text-right before:text-code-muted before:select-none before:content-[attr(data-line)]">
          {line.split(TOKENS).map((part, j) => {
            if (j % 2 === 0) return part;
            const string = part.startsWith('"') || part.startsWith("'");
            return <span key={j} className={string ? "text-sky-200" : "font-semibold text-white"}>{part}</span>;
          })}{i < lines.length - 1 ? "\n" : null}
        </span>
      ))}</code>
    </pre>
  );
}

function CopyButton({ value, command = false }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      notify.error("Could not copy. Select the code and copy it manually.");
    }
  };
  const label = copied ? "Copied" : command ? "Copy command" : "Copy code";
  return (
    <Button type="button" onClick={copy} aria-label={label} title={label}
      variant="ghost" size={command ? "icon" : "default"}
      className={command ? "text-muted-foreground" : cn(codeButton, "gap-1.5 max-[500px]:size-9 max-[500px]:px-0")}>
      {copied ? <Check /> : <Copy />}
      {!command && <span className="max-[500px]:sr-only" aria-live="polite">{label}</span>}
    </Button>
  );
}

function downloadExample({ code, filename }) {
  const href = URL.createObjectURL(new Blob([code + "\n"], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.download = filename;
  link.href = href;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export default function CodePreview({ model, prompt, image }) {
  const [origin, setOrigin] = useState("");
  const [language, setLanguage] = useState("python");
  const [endpoint, setEndpoint] = useState("images");
  const [streaming, setStreaming] = useState(false);
  const [wrap, setWrap] = useState(true);
  const viaChat = !image || endpoint === "chat";
  const example = origin && model ? buildCodeExample({
    origin, model, prompt: typeof prompt === "string" ? prompt : "", image, language, viaChat, streaming,
  }) : null;

  return (
    <Dialog open={Boolean(example)} onOpenChange={(open) => setOrigin(open ? window.location.origin : "")}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="max-sm:size-9 max-sm:px-0" disabled={!model}
          aria-label="View code" title="View code">
          <CodeXml className="text-icon-teal" /><span className="max-sm:hidden">View code</span>
        </Button>
      </DialogTrigger>
      {example && (
        <DialogContent className="flex max-h-[min(92dvh,52rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(47rem,94vw)]">
          <div className="flex min-w-0 shrink-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 pt-4 pr-12 sm:pl-5">
            <DialogTitle>Code example</DialogTitle>
            <DialogDescription className="min-w-0 truncate font-mono text-xs" data-i18n-skip="true">{model}</DialogDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 px-3 py-3 sm:gap-x-3 sm:px-5">
            <SegmentedControl ariaLabel="Code language" options={CODE_LANGUAGES} value={language} onChange={setLanguage}
              className={cn("max-sm:min-w-0 max-sm:flex-1 max-sm:[&_button]:h-9 max-sm:[&_button]:flex-1",
                image ? "max-sm:basis-full" : "max-[400px]:[&_button]:px-1.5 max-[400px]:[&_button]:text-xs")} />
            {image && (
              <Select aria-label="API endpoint" className="min-w-0 max-sm:flex-1 sm:ml-auto"
                selectClassName="max-sm:text-sm" placeholder="" value={endpoint} options={ENDPOINTS}
                onChange={(event) => setEndpoint(event.target.value)} />
            )}
            {viaChat && (
              <label className={cn("flex h-9 shrink-0 items-center gap-2 text-sm", !image && "ml-auto")}>
                <Switch checked={streaming} onCheckedChange={setStreaming} size="sm" />
                <span>Stream</span>
              </label>
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col bg-code text-code-foreground">
            <div className="flex shrink-0 items-center justify-between gap-x-1 border-b border-white/15 px-2 py-1.5 sm:pr-3 sm:pl-5">
              <code data-i18n-skip="true" title={example.endpoint} className="min-w-0 text-xs text-code-muted max-[365px]:text-[11px]">
                <span className="font-semibold text-code-foreground max-[365px]:hidden">POST </span>{example.endpoint.split("?")[0]}
              </code>
              <div className="ml-auto flex items-center gap-0.5">
                <Button type="button" variant="ghost" size="icon" aria-label="Wrap lines" title="Wrap lines"
                  className={cn(codeButton, "aria-pressed:bg-white/15")} aria-pressed={wrap} onClick={() => setWrap(!wrap)}><WrapText /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Download code" title={example.filename}
                  className={codeButton} onClick={() => downloadExample(example)}><Download /></Button>
                <CopyButton key={example.filename + endpoint + streaming} value={example.code} />
              </div>
            </div>
            <CodeLines key={example.filename + endpoint + streaming} code={example.code} wrap={wrap} />
          </div>
          <div className="shrink-0 px-4 py-3 text-sm text-muted-foreground sm:px-5 [@media(max-height:510px)]:hidden">
            <div className="flex items-center gap-2">
              <Terminal className="size-4 shrink-0" aria-hidden />
              <code className="min-w-0 break-words text-xs text-foreground" data-i18n-skip="true">{example.setup}</code>
              {language !== "curl" && <CopyButton key={language} command value={example.setup} />}
            </div>
            {example.inputs.length > 0 && (
              <p className="mt-1 text-xs">
                <span>Save the reference images next to the script as</span>{" "}
                <code className="text-foreground" data-i18n-skip="true">{example.inputs.join(", ")}</code>
              </p>
            )}
            <p className="mt-1">Set ROUTER2K_API_KEY in your environment. Your key is never included in the example.</p>
            {!image && <p>Only the latest text is included. Chat history and attachments stay out of the example.</p>}
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
