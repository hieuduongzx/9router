"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { formatContext, formatRate } from "@/shared/utils/rates";
import CapacityBadges from "@/shared/components/CapacityBadges";
import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import LegacySelect from "@/shared/components/Select";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
} from "@/shared/components/ui/table";

const SORTS = {
  model: (model) => model.id.toLowerCase(),
  context: (model) => Number(model.capabilities?.contextWindow) || 0,
  input: (model) => (model.pricing?.input == null ? null : Number(model.pricing.input)),
  output: (model) => (model.pricing?.output == null ? null : Number(model.pricing.output)),
};

function compare(a, b, direction) {
  // Unpriced models stay last in both directions.
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  const order = a < b ? -1 : a > b ? 1 : 0;
  return direction === "asc" ? order : -order;
}

export default function ModelsCatalog() {
  const { models, loading, error } = usePublishedModels();
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("");
  const [sort, setSort] = useState({ key: "model", direction: "asc" });

  const providers = useMemo(() => {
    const counts = new Map();
    for (const model of models) {
      const name = String(model.provider || "").trim();
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [models]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const read = SORTS[sort.key];
    return models
      .filter(
        (model) =>
          (!provider || String(model.provider || "").trim() === provider) &&
          (!needle || `${model.id} ${model.provider || ""}`.toLowerCase().includes(needle)),
      )
      .sort((a, b) => compare(read(a), read(b), sort.direction));
  }, [models, query, provider, sort]);

  const head = (key, label, numeric) => (
    <TableHead numeric={numeric} aria-sort={sort.key === key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
      <TableSortButton
        direction={sort.key === key ? sort.direction : null}
        onClick={() =>
          setSort((current) => ({ key, direction: current.key === key && current.direction === "asc" ? "desc" : "asc" }))
        }
      >
        {label}
      </TableSortButton>
    </TableHead>
  );

  const reset = () => {
    setQuery("");
    setProvider("");
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-6">
        <label className="relative block sm:w-80">
          <span className="sr-only">Search models</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Model or provider" className="pl-9" />
        </label>
        <LegacySelect
          aria-label="Provider"
          value={provider}
          onChange={(event) => setProvider(event.target.value)}
          options={[{ value: "", label: "All providers" }, ...providers.map(([name, count]) => ({ value: name, label: `${name} (${count})` }))]}
          className="sm:w-56"
        />
        <p className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {loading ? "" : `${visible.length} of ${models.length} models`}
        </p>
      </div>

      {loading ? (
        <div className="grid gap-3 px-6 pb-6" role="status" aria-label="Loading models">
          {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11" />)}
        </div>
      ) : error ? (
        <EmptyState title="The catalog did not load" description={`${error}. Reload the page to try again.`} />
      ) : models.length === 0 ? (
        <EmptyState title="No models are published yet" description="Rates appear here as soon as the administrator publishes a model." />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No model matches"
          description="Try a shorter name, or clear the filters."
          action={<Button variant="outline" onClick={reset}>Clear filters</Button>}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {head("model", "Model")}
              <TableHead className="max-lg:hidden">Capabilities</TableHead>
              <TableHead numeric className="max-md:hidden">
                <TableSortButton
                  direction={sort.key === "context" ? sort.direction : null}
                  onClick={() => setSort((c) => ({ key: "context", direction: c.key === "context" && c.direction === "desc" ? "asc" : "desc" }))}
                >
                  Context
                </TableSortButton>
              </TableHead>
              {head("input", "Input per 1M", true)}
              {head("output", "Output per 1M", true)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((model) => (
              <TableRow key={model.id}>
                <TableCell className="max-w-[24rem] max-sm:max-w-[11rem]">
                  <span className="flex min-w-0 items-center gap-3">
                    <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-8 max-sm:hidden" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold" title={model.id}>{model.id}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{model.provider}</span>
                    </span>
                  </span>
                </TableCell>
                <TableCell className="max-lg:hidden"><CapacityBadges caps={model.capabilities} /></TableCell>
                <TableCell numeric className="max-md:hidden">{formatContext(model.capabilities?.contextWindow)}</TableCell>
                <TableCell numeric className="font-semibold">{formatRate(model.pricing?.input)}</TableCell>
                <TableCell numeric className="font-semibold">{formatRate(model.pricing?.output)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
