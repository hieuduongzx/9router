"use client";

import { useState } from "react";
import { cn } from "@/shared/utils/cn";
import { Icon } from "@/shared/components/ui/icon";

export default function TerminalBlock({ command, label, className, prompt = "$" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className={cn(className)}>
      {label && (
        <div className="mb-1.5 text-[13px] font-semibold text-foreground">
          {label}
        </div>
      )}
      <div className="terminal-block flex items-center justify-between gap-3 py-2 pl-4 pr-2">
        <code className="min-w-0 flex-1 truncate">
          {prompt ? <span className="terminal-prompt mr-2">{prompt}</span> : null}
          {command}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className="flex shrink-0 items-center justify-center size-8 rounded-sm text-white/75 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          aria-label="Copy command"
        >
          <Icon name={copied ? "check" : "content_copy"} className="size-[15px]" />
        </button>
      </div>
    </div>
  );
}
