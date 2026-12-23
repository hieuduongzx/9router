"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";

import Modal from "./Modal";
import SegmentedControl from "./SegmentedControl";
import { Skeleton } from "./Loading";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";

const REGISTRY_ENDPOINT = "/api/cli-tools/cowork-mcp-registry";
const TOOLS_ENDPOINT = "/api/cli-tools/cowork-mcp-tools";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "authless", label: "No sign-in" },
  { value: "oauth", label: "Sign-in" },
];

export default function McpMarketplaceModal({ isOpen, onClose, onAdd, addedNames = [] }) {
  const [servers, setServers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState(null);
  const [expandedUrl, setExpandedUrl] = useState(null);
  const [toolsCache, setToolsCache] = useState({});
  const [toolsLoading, setToolsLoading] = useState({});
  const [toolSelection, setToolSelection] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    if (servers.length > 0) return;
    setLoading(true);
    fetch(REGISTRY_ENDPOINT)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setServers(d.servers || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [isOpen]);

  const addedSet = useMemo(() => new Set(addedNames), [addedNames]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return servers.filter((s) => {
      if (filter === "authless" && s.oauth) return false;
      if (filter === "oauth" && !s.oauth) return false;
      if (!q) return true;
      return (
        (s.title || "").toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q) ||
        (s.name || "").toLowerCase().includes(q)
      );
    });
  }, [servers, search, filter]);

  const fetchTools = async (server) => {
    if (toolsCache[server.url]) return;
    setToolsLoading((p) => ({ ...p, [server.url]: true }));
    try {
      const r = await fetch(TOOLS_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: server.url }),
      });
      const d = await r.json();
      const tools = d.tools || [];
      const fallback = Array.isArray(server.toolNames) ? server.toolNames : [];
      const toolNames = tools.length > 0 ? tools.map((t) => t.name) : fallback;
      setToolsCache((p) => ({ ...p, [server.url]: { tools, requiresAuth: !!d.requiresAuth, error: d.error } }));
      // Default: all checked
      setToolSelection((p) => ({ ...p, [server.url]: Object.fromEntries(toolNames.map((t) => [t, true])) }));
    } catch (e) {
      setToolsCache((p) => ({ ...p, [server.url]: { tools: [], error: e.message } }));
    } finally {
      setToolsLoading((p) => ({ ...p, [server.url]: false }));
    }
  };

  const expandServer = (server) => {
    if (expandedUrl === server.url) {
      setExpandedUrl(null);
      return;
    }
    setExpandedUrl(server.url);
    fetchTools(server);
  };

  const toggleTool = (url, tool) => {
    setToolSelection((prev) => ({ ...prev, [url]: { ...prev[url], [tool]: !prev[url]?.[tool] } }));
  };

  const setAllTools = (url, value) => {
    const sel = toolSelection[url] || {};
    setToolSelection((prev) => ({ ...prev, [url]: Object.fromEntries(Object.keys(sel).map((t) => [t, value])) }));
  };

  const confirmAdd = (server) => {
    const sel = toolSelection[server.url] || {};
    const enabled = Object.keys(sel).filter((t) => sel[t]);
    onAdd?.({
      name: server.slug || server.name,
      title: server.title,
      description: server.description,
      url: server.url,
      transport: server.transport,
      oauth: server.oauth,
      toolNames: enabled,
    });
    setExpandedUrl(null);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Browse MCP servers" size="xl">
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search servers"
              aria-label="Search servers"
              className="pl-9"
            />
          </div>
          <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} ariaLabel="Sign-in" />
        </div>

        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}

        {loading ? (
          <div className="grid gap-2" role="status" aria-label="Loading">
            {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-16 rounded-lg" />)}
          </div>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {servers.length ? "No server matches. Try another word or filter." : "The server list is empty right now. Add a server by its address instead."}
          </p>
        ) : null}

        {!loading && filtered.length > 0 ? (
          <ul className="max-h-[60vh] divide-y overflow-y-auto border-y">
            {filtered.map((server) => {
              const added = addedSet.has(server.slug || server.name);
              const expanded = expandedUrl === server.url;
              const cache = toolsCache[server.url];
              const probing = toolsLoading[server.url];
              const selection = toolSelection[server.url] || {};
              const toolKeys = Object.keys(selection);
              return (
                <li key={server.url} className="py-3 pr-1">
                  <div className="flex items-start gap-3">
                    {server.iconUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={server.iconUrl} alt="" className="size-8 shrink-0 rounded-sm object-contain" onError={(event) => { event.target.style.visibility = "hidden"; }} loading="lazy" decoding="async" />
                    ) : (
                      <span aria-hidden className="size-8 shrink-0 rounded-sm bg-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold" data-i18n-skip="true">{server.title}</p>
                      {server.description ? <p className="line-clamp-2 text-[13px] text-muted-foreground">{server.description}</p> : null}
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <span>{server.oauth ? "Sign-in required" : "No sign-in"}</span>
                        {server.toolCount > 0 ? <span> · {server.toolCount} tools</span> : null}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant={added ? "ghost" : "outline"}
                      size="sm"
                      disabled={added}
                      aria-expanded={added ? undefined : expanded}
                      onClick={() => expandServer(server)}
                    >
                      {added ? <Check aria-hidden /> : null}
                      <span>{added ? "Added" : expanded ? "Close" : "Choose tools"}</span>
                    </Button>
                  </div>
                  {expanded ? (
                    <div className="mt-3 grid gap-3 rounded-lg bg-muted p-4 sm:ml-11">
                      {probing ? (
                        <p className="flex items-center gap-2 text-[13px] text-muted-foreground" role="status">
                          <Loader2 aria-hidden className="size-4 animate-spin" />
                          <span>Asking the server for its tools</span>
                        </p>
                      ) : null}
                      {!probing && cache?.requiresAuth ? (
                        <p className="text-[13px] text-muted-foreground">
                          This server needs a sign-in. Add it, apply the settings, then sign in from Cowork. Its tools show up after the first connection.
                        </p>
                      ) : null}
                      {!probing && cache?.error && !cache?.requiresAuth ? (
                        <p className="text-[13px] text-destructive">The server did not answer: {cache.error}</p>
                      ) : null}
                      {!probing && toolKeys.length === 0 && cache && !cache.requiresAuth && !cache.error ? (
                        <p className="text-[13px] text-muted-foreground">This server lists no tools.</p>
                      ) : null}
                      {!probing && toolKeys.length > 0 ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[13px] text-muted-foreground">
                              {toolKeys.filter((key) => selection[key]).length} of {toolKeys.length} tools on
                            </p>
                            <div className="flex gap-1">
                              <Button type="button" variant="ghost" size="sm" onClick={() => setAllTools(server.url, true)}>Select all</Button>
                              <Button type="button" variant="ghost" size="sm" onClick={() => setAllTools(server.url, false)}>Select none</Button>
                            </div>
                          </div>
                          <div className="grid max-h-56 gap-x-4 overflow-y-auto sm:grid-cols-2">
                            {toolKeys.map((tool) => (
                              <label key={tool} className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 text-[13px]">
                                <Checkbox checked={!!selection[tool]} onCheckedChange={() => toggleTool(server.url, tool)} />
                                <span className="min-w-0 break-all" data-i18n-skip="true">{tool}</span>
                              </label>
                            ))}
                          </div>
                        </>
                      ) : null}
                      <Button type="button" className="w-fit" onClick={() => confirmAdd(server)} disabled={probing}>Add server</Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {!loading && servers.length > 0 ? (
          <p className="text-[13px] text-muted-foreground">{filtered.length} of {servers.length} servers</p>
        ) : null}
      </div>
    </Modal>
  );
}
