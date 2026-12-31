"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search, TriangleAlert } from "lucide-react";

import { EmptyState, SegmentedControl, Skeleton } from "@/shared/components";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { CLI_TOOLS, MITM_TOOLS } from "@/shared/constants/cliTools";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { ToolIcon, ToolStateBadge } from "./components/ToolLayout";

const ALL_STATUSES_URL = "/api/cli-tools/all-statuses";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "configured", label: "Connected" },
  { value: "not_configured", label: "Not set up" },
];

/** Tools a person can act on come first; the ones this machine lacks come last. */
const GROUPS = [
  { id: "found", title: "On this machine", states: ["configured", "not_configured"] },
  { id: "guide", title: "Set up by hand", hint: "Router2k cannot read these, so each page lists the steps.", states: ["guide"] },
  { id: "unknown", title: "Status unknown", states: ["unknown"] },
  { id: "missing", title: "Not installed", hint: "You can still copy a ready-made config for another machine.", states: ["missing"] },
];

function toolState(tool, status) {
  if (tool.configType === "guide") return "guide";
  if (!status || status.error) return "unknown";
  if (!status.installed) return "missing";
  return status.has9Router ? "configured" : "not_configured";
}

function ToolRow({ tool, href, state }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-16 items-center gap-4 px-5 py-3 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-6"
      >
        <ToolIcon tool={tool} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold" data-i18n-skip="true">{tool.name}</p>
          <p className="text-sm text-muted-foreground max-sm:line-clamp-1">{tool.description}</p>
        </div>
        {state ? <ToolStateBadge state={state} /> : null}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

export default function CLIToolsPageClient() {
  const shellPath = useShellPath();
  const [statuses, setStatuses] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch(ALL_STATUSES_URL);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The server did not answer");
      setStatuses(await res.json());
    } catch (err) {
      setError(err.message);
      setStatuses({});
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const tools = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return Object.entries(CLI_TOOLS)
      .map(([id, tool]) => ({ id, tool, state: toolState(tool, statuses?.[id]) }))
      .filter(({ tool, state }) => (filter === "all" || state === filter)
        && (!needle || `${tool.name} ${tool.description}`.toLowerCase().includes(needle)));
  }, [statuses, query, filter]);
  // States are listed best first, so connected tools lead their group.
  const groups = GROUPS.map((group) => ({
    ...group,
    tools: group.states.flatMap((state) => tools.filter((item) => item.state === state)),
  })).filter((group) => group.tools.length);
  const clear = () => { setQuery(""); setFilter("all"); };

  return (
    <div className="grid min-w-0 gap-8">
      <section className="grid min-w-0 gap-4" aria-label="Tools">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tools" aria-label="Search tools" className="pl-9" />
          </div>
          <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} ariaLabel="Status" />
        </div>

        {error ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>Could not check which tools are installed</AlertTitle>
            <AlertDescription>
              <p>{error}</p>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={load}>Check again</Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {statuses === null ? (
          <div className="divide-y rounded-lg border bg-card" role="status" aria-label="Loading">
            {Array.from({ length: 8 }, (_, row) => (
              <div key={row} className="flex h-16 items-center gap-4 px-5 sm:px-6">
                <Skeleton className="size-8" />
                <Skeleton className="h-4 w-48" />
              </div>
            ))}
          </div>
        ) : groups.length ? (
          <div className="grid min-w-0 gap-6">
            {groups.map((group) => (
              <section key={group.id} aria-labelledby={`cli-group-${group.id}`}>
                <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
                  <h2 id={`cli-group-${group.id}`} className="text-base font-semibold">{group.title}</h2>
                  <span className="text-sm tabular-nums text-muted-foreground">{group.tools.length}</span>
                  {group.hint ? <p className="text-sm text-muted-foreground sm:ml-2">{group.hint}</p> : null}
                </div>
                <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                  {group.tools.map(({ id, tool, state }) => (
                    <ToolRow key={id} tool={tool} state={state} href={shellPath(`/dashboard/cli-tools/${id}`)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <EmptyState
            className="rounded-lg border bg-card"
            title={filter === "configured" && !query.trim() ? "No tool is connected yet" : "No tool matches"}
            description={filter === "configured" && !query.trim()
              ? "Open a tool, choose an API key and save. It then sends its requests through Router2k."
              : "Clear the search or choose another status."}
            action={<Button type="button" variant="outline" onClick={clear}>Show all tools</Button>}
          />
        )}
        <p className="text-sm text-muted-foreground">Status is read from the machine Router2k runs on.</p>
      </section>

      <section aria-labelledby="mitm-tools-title">
        <h2 id="mitm-tools-title" className="text-lg font-semibold">Apps without an endpoint setting</h2>
        <p className="mb-4 mt-1 max-w-[70ch] text-sm text-muted-foreground">
          These apps always call their own servers. Router2k can intercept that traffic, which means installing a certificate and changing DNS on this machine.
        </p>
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {Object.entries(MITM_TOOLS).map(([id, tool]) => (
            <ToolRow key={id} tool={tool} href={shellPath("/dashboard/mitm")} />
          ))}
        </ul>
      </section>
    </div>
  );
}
