"use client";

import { memo, useMemo } from "react";
import { Check, Copy, RotateCcw } from "lucide-react";

import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { textValue } from "./chatStorage";

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const usd = (value) => (value === 0 ? "$0" : value < 0.0001 ? "<$0.0001" : `$${value.toFixed(value < 0.01 ? 4 : 3)}`);

// Replies are printed as text; only fenced code gets its own block. Nothing is parsed as HTML.
function splitCode(text) {
  return text.split(/(```[^\n]*\n[\s\S]*?(?:```|$))/g).filter(Boolean).map((part) => {
    const match = part.match(/^```([^\n]*)\n([\s\S]*?)(?:```)?$/);
    return match ? { code: match[2].replace(/\n$/, ""), language: match[1].trim() } : { text: part.replace(/^\n+|\n+$/g, "") };
  }).filter((part) => part.code !== undefined || part.text);
}

function CodeBlock({ code, language }) {
  const { copied, copy } = useCopyToClipboard(1500);
  return (
    <div className="terminal-block overflow-hidden">
      <div className="flex items-center justify-between pl-4 pr-1.5 pt-1.5 text-xs">
        <span className="opacity-70">{language || "code"}</span>
        <button
          type="button"
          onClick={() => copy(code)}
          aria-label={copied ? "Copied" : "Copy code"}
          className="flex size-9 items-center justify-center rounded-sm text-white/80 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 pb-4" tabIndex={0}><code>{code}</code></pre>
    </div>
  );
}

function ReplyFacts({ message }) {
  const facts = [
    message.usage ? `${message.usage.input.toLocaleString()} tokens in, ${message.usage.output.toLocaleString()} out` : "",
    Number.isFinite(message.costUsd) ? `about ${usd(message.costUsd)}` : "",
    Number.isFinite(message.firstTokenMs) ? `first word after ${seconds(message.firstTokenMs)}` : "",
    Number.isFinite(message.totalMs) ? `${seconds(message.totalMs)} in total` : "",
  ].filter(Boolean);
  if (!facts.length) return null;
  return <p className="py-1 text-[13px] tabular-nums text-muted-foreground">{facts.join(" · ")}</p>;
}

const ChatMessage = memo(function ChatMessage({ message, streamingText, onRetry }) {
  const { copied, copy } = useCopyToClipboard(1500);
  const streaming = streamingText !== undefined;
  const legacyError = message.status === "error" && !message.error;
  const content = streaming ? streamingText : legacyError ? "" : textValue(message.content);
  const parts = useMemo(() => (message.role === "assistant" ? splitCode(content) : []), [message.role, content]);

  if (message.role === "user") {
    return (
      <li className="ml-auto max-w-[85%]">
        <h3 className="sr-only">You</h3>
        {message.attachments?.length ? (
          <div className="mb-2 flex flex-wrap justify-end gap-2">
            {message.attachments.map((attachment) => (attachment.dataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={attachment.id} src={attachment.dataUrl} alt={attachment.name} className="max-h-56 max-w-full rounded-lg border object-contain" />
            ) : (
              <span key={attachment.id} className="rounded-lg border px-3 py-2 text-[13px] text-muted-foreground">{attachment.name}</span>
            )))}
          </div>
        ) : null}
        {content ? <p className="ml-auto w-fit max-w-full whitespace-pre-wrap break-words rounded-xl bg-secondary px-4 py-2.5 text-[15px] leading-6" data-i18n-skip="true">{content}</p> : null}
      </li>
    );
  }

  return (
    <li className="min-w-0">
      <h3 className="mb-1.5 text-[13px] font-semibold" data-i18n-skip="true">{message.modelName || "Assistant"}</h3>
      {parts.length ? (
        <div className="grid min-w-0 gap-3 text-[15px] leading-7" data-i18n-skip="true">
          {parts.map((part, index) => (part.code !== undefined
            ? <CodeBlock key={index} code={part.code} language={part.language} />
            : <p key={index} className="whitespace-pre-wrap break-words">{part.text}</p>))}
        </div>
      ) : null}
      {streaming && !content ? <p className="animate-pulse text-[15px] text-muted-foreground motion-reduce:animate-none">Waiting for the reply</p> : null}
      {message.status === "stopped" && !streaming ? <p className="mt-2 text-[13px] text-muted-foreground">Stopped before the end.</p> : null}
      {message.status === "done" && !content ? <p className="text-[15px] text-muted-foreground">The model sent an empty reply.</p> : null}
      {message.status === "error" ? (
        <Alert variant="destructive" className="mt-2"><AlertDescription className="break-words">{message.error || textValue(message.content)}</AlertDescription></Alert>
      ) : null}
      {!streaming ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="-ml-2 flex">
            {content ? (
              <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" onClick={() => copy(content)} aria-label={copied ? "Copied" : "Copy reply"} title="Copy reply">
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              </Button>
            ) : null}
            {onRetry ? (
              <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" onClick={() => onRetry(message.id)} aria-label="Try again" title="Try again">
                <RotateCcw aria-hidden />
              </Button>
            ) : null}
          </div>
          <ReplyFacts message={message} />
        </div>
      ) : null}
    </li>
  );
});

export default ChatMessage;
