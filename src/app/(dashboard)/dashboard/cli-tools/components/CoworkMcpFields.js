"use client";

import { useState } from "react";
import { ExternalLink, X } from "lucide-react";

import { Input, McpMarketplaceModal, Modal } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { AddButton, Field, SwitchField } from "./ToolLayout";

const EXA = "exa";
const EMPTY_FORM = { name: "", url: "" };

function ServerRow({ title, detail, onRemove }) {
  return (
    <li className="flex min-w-0 items-center gap-2 py-1.5 pl-3 pr-1.5">
      <div className="min-w-0 flex-1" data-i18n-skip="true">
        <p className="text-sm font-semibold">{title}</p>
        {detail ? <p className="break-words text-[13px] text-muted-foreground">{detail}</p> : null}
      </div>
      <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`Remove ${title}`}>
        <X aria-hidden />
      </Button>
    </li>
  );
}

/** MCP servers and local plugins Cowork starts with. All of it is written on Apply. */
export default function CoworkMcpFields({
  status,
  plugins,
  onPluginsChange,
  customPlugins,
  onCustomPluginsChange,
  localPlugins,
  onLocalPluginsChange,
}) {
  const [browsing, setBrowsing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const remotePlugins = plugins.filter((plugin) => plugin.name !== EXA);
  const exaDefault = (status?.defaultPlugins || []).find((plugin) => plugin.name === EXA);
  const stdioPlugins = Array.isArray(status?.localStdioPlugins) ? status.localStdioPlugins : [];

  const addPlugin = (plugin) => {
    if (!plugins.some((item) => item.name === plugin.name)) onPluginsChange([...plugins, plugin]);
  };

  const toggleExa = (enabled) => {
    const others = plugins.filter((plugin) => plugin.name !== EXA);
    onPluginsChange(enabled && exaDefault ? [...others, exaDefault] : others);
  };

  const toggleLocal = (name, enabled) => {
    onLocalPluginsChange(enabled ? [...localPlugins, name] : localPlugins.filter((item) => item !== name));
  };

  const addCustom = (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const url = form.url.trim();
    if (!name || !url) return;
    onCustomPluginsChange([...customPlugins.filter((plugin) => plugin.name !== name), { name, url, transport: "sse", custom: true }]);
    setAdding(false);
  };

  return (
    <>
      <Field label="MCP servers" hint="Extra tools Cowork can call over the network.">
        <div className="grid gap-2">
          {remotePlugins.length || customPlugins.length ? (
            <ul className="divide-y rounded-lg border">
              {remotePlugins.map((plugin) => (
                <ServerRow
                  key={plugin.name}
                  title={plugin.title || plugin.name}
                  detail={[
                    plugin.oauth ? "Sign-in required" : "",
                    Array.isArray(plugin.toolNames) && plugin.toolNames.length
                      ? `${plugin.toolNames.slice(0, 6).join(", ")}${plugin.toolNames.length > 6 ? `, +${plugin.toolNames.length - 6}` : ""}`
                      : "",
                  ].filter(Boolean).join(" · ")}
                  onRemove={() => onPluginsChange(plugins.filter((item) => item.name !== plugin.name))}
                />
              ))}
              {customPlugins.map((plugin) => (
                <ServerRow
                  key={plugin.name}
                  title={plugin.name}
                  detail={plugin.url}
                  onRemove={() => onCustomPluginsChange(customPlugins.filter((item) => item.name !== plugin.name))}
                />
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">No MCP servers added.</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <AddButton onClick={() => setBrowsing(true)}>Browse servers</AddButton>
            <AddButton onClick={() => { setForm(EMPTY_FORM); setAdding(true); }}>Add by address</AddButton>
            <a
              href="https://mcp.so"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1.5 px-1 text-[13px] font-semibold underline underline-offset-4"
            >
              <span>Find more on mcp.so</span>
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          </div>
        </div>
      </Field>
      <SwitchField
        label="Web search and fetch through Exa"
        hint="Replaces Cowork's own web tools and removes the duplicates from its tool list."
        checked={plugins.some((plugin) => plugin.name === EXA)}
        onChange={toggleExa}
        disabled={!exaDefault && !plugins.some((plugin) => plugin.name === EXA)}
      />
      {stdioPlugins.map((plugin) => {
        const isBrowser = plugin.name === "browsermcp";
        return (
          <SwitchField
            key={plugin.name}
            label={isBrowser ? "Browser control through Browser MCP" : plugin.title}
            hint={(
              <>
                <span>
                  {isBrowser ? "Controls the Chrome you have open and replaces Cowork's own browser tools." : plugin.description}
                </span>{" "}
                <span>Runs on your machine through npx, so Node.js must be installed.</span>
                {plugin.extensionUrl ? (
                  <>
                    {" "}
                    <a href={plugin.extensionUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground underline underline-offset-4">
                      Install the Chrome extension
                    </a>
                  </>
                ) : null}
              </>
            )}
            checked={localPlugins.includes(plugin.name)}
            onChange={(enabled) => toggleLocal(plugin.name, enabled)}
          />
        );
      })}

      <McpMarketplaceModal
        isOpen={browsing}
        onClose={() => setBrowsing(false)}
        onAdd={addPlugin}
        addedNames={plugins.map((plugin) => plugin.name)}
      />
      <Modal
        isOpen={adding}
        onClose={() => setAdding(false)}
        title="Add an MCP server"
        size="sm"
        footer={(
          <>
            <Button type="button" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" form="cowork-mcp-form" disabled={!form.name.trim() || !form.url.trim()}>Add server</Button>
          </>
        )}
      >
        <form id="cowork-mcp-form" onSubmit={addCustom} className="grid gap-4">
          <Input
            label="Name"
            placeholder="my-mcp"
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value.replace(/\s+/g, "-").toLowerCase() }))}
          />
          <Input
            label="SSE address"
            placeholder="https://your-mcp-server.com/sse"
            value={form.url}
            onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))}
          />
        </form>
      </Modal>
    </>
  );
}
