"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";

import { ModelSelectModal, TerminalBlock } from "@/shared/components";
import { ConfigFiles } from "@/shared/components/ManualConfigModal";
import ApiKeySelect from "./ApiKeySelect";
import { ModelInput, previewKey, ToolIcon, ToolNotes, ToolStateBadge } from "./ToolLayout";

/** Tools Router2k can't configure itself: the steps to follow, with your key and model filled in. */
export default function DefaultToolCard({ tool, baseUrl, apiKeys, activeProviders = [], cloudEnabled = false }) {
  const [showModelModal, setShowModelModal] = useState(false);
  const [modelValue, setModelValue] = useState("");
  const [selectedApiKey, setSelectedApiKey] = useState(() => apiKeys?.[0]?.key || "");
  const apiKey = previewKey(selectedApiKey, cloudEnabled);

  const replaceVars = (text) => {
    const root = baseUrl || "http://localhost:20128";
    return text
      .replace(/\{\{baseUrl\}\}/g, root.endsWith("/v1") ? root : `${root}/v1`)
      .replace(/\{\{apiKey\}\}/g, apiKey)
      .replace(/\{\{model\}\}/g, modelValue || "provider/model-id");
  };

  const needsCloud = (tool.requiresExternalUrl || tool.requiresCloud) && !cloudEnabled;
  // Cloud-only tools stay unavailable until the hosted endpoint is enabled.
  const notes = (tool.notes || []).filter((note) => note.type !== "cloudCheck" || !cloudEnabled);
  const steps = needsCloud ? [] : tool.guideSteps || [];

  return (
    <div className="grid min-w-0 gap-6">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-5 py-4 sm:px-6">
        <ToolIcon tool={tool} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{tool.name}</p>
          <p className="text-[13px] text-muted-foreground">{tool.description}</p>
        </div>
        <ToolStateBadge state="guide" />
      </div>

      <ToolNotes notes={notes} />

      {steps.length ? (
        <ol className="divide-y rounded-xl border bg-card px-5 sm:px-6">
          {steps.map((item) => (
            <li key={item.step} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 py-5">
              <span className="text-sm font-semibold tabular-nums text-muted-foreground">{item.step}</span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">{item.title}</h2>
                {item.desc ? <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{item.desc}</p> : null}
                {item.docsUrl ? (
                  <a href={item.docsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4">
                    <span>Open the guide</span>
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                ) : null}
                {item.type === "apiKeySelector" ? (
                  <div className="mt-3 max-w-xl"><ApiKeySelect value={selectedApiKey} onChange={setSelectedApiKey} apiKeys={apiKeys} /></div>
                ) : null}
                {item.type === "modelSelector" ? (
                  <div className="mt-3 max-w-xl">
                    <ModelInput
                      label="Model"
                      value={modelValue}
                      onChange={setModelValue}
                      onPick={() => setShowModelModal(true)}
                      canPick={activeProviders.length > 0}
                    />
                  </div>
                ) : null}
                {item.value ? (
                  item.copyable
                    ? <TerminalBlock className="mt-3 max-w-xl" command={replaceVars(item.value)} prompt="" />
                    : <code className="mt-3 inline-block max-w-full break-all rounded-sm bg-muted px-2 py-1 font-mono text-[13px]" data-i18n-skip="true">{replaceVars(item.value)}</code>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {!needsCloud && tool.codeBlock ? (
        <section className="min-w-0 rounded-xl border bg-card p-5 sm:p-6" aria-labelledby="guide-config-title">
          <h2 id="guide-config-title" className="mb-4 text-base font-semibold">Config to paste</h2>
          <ConfigFiles
            configs={[{ filename: tool.codeBlock.filename || tool.codeBlock.language, content: replaceVars(tool.codeBlock.code) }]}
            secret={apiKey}
          />
        </section>
      ) : null}

      {showModelModal ? (
        <ModelSelectModal
          isOpen={showModelModal}
          onClose={() => setShowModelModal(false)}
          onSelect={(model) => setModelValue(model.value)}
          selectedModel={modelValue}
          activeProviders={activeProviders}
          title="Choose a model"
        />
      ) : null}
    </div>
  );
}
