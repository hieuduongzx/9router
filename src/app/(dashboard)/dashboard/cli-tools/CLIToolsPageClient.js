"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search, TriangleAlert } from "lucide-react";

import { SegmentedControl, Skeleton } from "@/shared/components";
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
          <p className="text-[13px] text-muted-foreground max-sm:line-clamp-1">{tool.description}</p>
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
          <div className="divide-y rounded-xl border bg-card" role="status" aria-label="Loading">
            {Array.from({ length: 8 }, (_, row) => (
              <div key={row} className="flex h-16 items-center gap-4 px-5 sm:px-6">
                <Skeleton className="size-8" />
                <Skeleton className="h-4 w-48" />
              </div>
            ))}
          </div>
        ) : tools.length ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {tools.map(({ id, tool, state }) => (
              <ToolRow key={id} tool={tool} state={state} href={shellPath(`/dashboard/cli-tools/${id}`)} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border px-6 py-12 text-center text-sm text-muted-foreground">No tool matches. Clear the search or choose another status.</p>
        )}
        <p className="text-[13px] text-muted-foreground">Status is read from the machine Router2k runs on.</p>
      </section>

      <section aria-labelledby="mitm-tools-title">
        <h2 id="mitm-tools-title" className="text-lg font-semibold">Apps without an endpoint setting</h2>
        <p className="mb-4 mt-1 max-w-[70ch] text-sm text-muted-foreground">
          These apps always call their own servers. Router2k can intercept that traffic, which means installing a certificate and changing DNS on this machine.
        </p>
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {Object.entries(MITM_TOOLS).map(([id, tool]) => (
            <ToolRow key={id} tool={tool} href={shellPath("/dashboard/mitm")} />
          ))}
        </ul>
      </section>
    </div>
  );
}
