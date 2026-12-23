"use client";

import { Check, Copy } from "lucide-react";

import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";

/** One command or value to copy. Wraps instead of clipping, so nothing is copied unseen. */
export default function TerminalBlock({ command, label, className, prompt = "$" }) {
  const { copied, copy } = useCopyToClipboard(1500);

  return (
    <div className={cn(className)}>
      {label ? <div className="mb-1.5 text-[13px] font-semibold text-foreground">{label}</div> : null}
      <div className="terminal-block flex items-start justify-between gap-3 py-2 pl-4 pr-2">
        <code className="min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere py-1.5" data-i18n-skip="true">
          {prompt ? <span className="terminal-prompt mr-2">{prompt}</span> : null}
          {command}
        </code>
        <button
          type="button"
          onClick={() => copy(command)}
          className="flex size-9 shrink-0 items-center justify-center rounded-sm text-white/80 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          aria-label={copied ? "Copied" : "Copy command"}
        >
          {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
        </button>
      </div>
    </div>
  );
}
