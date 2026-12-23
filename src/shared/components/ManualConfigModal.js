"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff } from "lucide-react";

import Modal from "./Modal";
import { Button } from "./ui/button";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { cn } from "@/shared/utils/cn";

const mask = (secret) => `${secret.slice(0, 6)}…${secret.slice(-4)}`;

/**
 * Config files to copy by hand. `secret` is printed masked until revealed; Copy
 * always copies the working content.
 */
export function ConfigFiles({ configs = [], secret = "", className }) {
  const { copied, copy } = useCopyToClipboard();
  const [revealed, setRevealed] = useState(false);
  const canMask = secret.length > 12 && configs.some((config) => config.content.includes(secret));

  return (
    <div className={cn("flex min-w-0 flex-col gap-5", className)}>
      {configs.map((config) => (
        <section key={config.filename} className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 flex-1 basis-56 break-all font-mono text-[13px]" data-i18n-skip="true">{config.filename}</span>
            {canMask && config.content.includes(secret) ? (
              <Button type="button" variant="ghost" size="sm" aria-pressed={revealed} onClick={() => setRevealed((value) => !value)}>
                {revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                <span>{revealed ? "Hide key" : "Show key"}</span>
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={() => copy(config.content, config.filename)}>
              {copied === config.filename ? <Check aria-hidden /> : <Copy aria-hidden />}
              <span>{copied === config.filename ? "Copied" : "Copy"}</span>
            </Button>
          </div>
          <pre className="terminal-block max-h-[26rem] overflow-auto whitespace-pre-wrap wrap-anywhere p-4 font-mono text-[13px]" data-i18n-skip="true" tabIndex={0}>
            {canMask && !revealed ? config.content.replaceAll(secret, mask(secret)) : config.content}
          </pre>
        </section>
      ))}
    </div>
  );
}

export default function ManualConfigModal({ isOpen, onClose, title = "Set up by hand", configs = [], secret = "" }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="xl">
      <ConfigFiles configs={configs} secret={secret} />
    </Modal>
  );
}
