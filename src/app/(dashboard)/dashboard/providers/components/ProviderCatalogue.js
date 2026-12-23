"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { Search } from "lucide-react";
import { EmptyState, SegmentedControl } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { describeMethods, listCatalogue } from "../providerInfo";
import { sortProviderCards } from "../utils";
import ProviderMark from "./ProviderMark";

const PAGE_SIZE = 24;
const NO_STATS = { allDisabled: false, hasActiveConnection: false };

const METHOD_OPTIONS = [
  { value: "all", label: "All" },
  { value: "oauth", label: "OAuth" },
  { value: "apikey", label: "API key" },
  { value: "free", label: "Free" },
  { value: "cookie", label: "Web cookie" },
  { value: "custom", label: "Custom" },
];

const CUSTOM_ENTRIES = [
  { id: "openai-compatible-", dialect: "openai", info: { name: "OpenAI-compatible", apiType: "chat" } },
  { id: "anthropic-compatible-", dialect: "anthropic", info: { name: "Anthropic-compatible" } },
].map((entry) => ({ ...entry, methods: new Set(["custom"]), detail: "Your own address and key" }));

const TILE_CLASS = "flex min-w-0 items-center gap-3 rounded-lg p-2.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60";

function EntryText({ entry, detail }) {
  return (
    <>
      <ProviderMark providerId={entry.id} info={entry.info} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{entry.info.name}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{detail}</span>
      </span>
    </>
  );
}

EntryText.propTypes = { entry: PropTypes.object.isRequired, detail: PropTypes.string.isRequired };

/**
 * Every provider that can be added, once each. Connected ones are left out until a search asks
 * for them by name, so "where is OpenAI?" still has an answer.
 */
export default function ProviderCatalogue({ connectedIds, searchRef, onOpen, onAddCustom }) {
  const shellPath = useShellPath();
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const entries = useMemo(
    () => [...CUSTOM_ENTRIES, ...sortProviderCards(listCatalogue().map((entry) => ({ ...entry, stats: NO_STATS })))],
    [],
  );

  const needle = query.trim().toLowerCase();
  const matching = entries.filter((entry) =>
    (method === "all" || entry.methods.has(method))
    && (needle ? `${entry.info.name} ${entry.id}`.toLowerCase().includes(needle) : !connectedIds.has(entry.id)));
  const visible = showAll || needle ? matching : matching.slice(0, PAGE_SIZE);

  return (
    <section aria-labelledby="add-provider" className="flex scroll-mt-20 flex-col gap-4" id="add">
      <div>
        <h2 id="add-provider" className="text-lg font-semibold">Add a provider</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          <span>Pick one to sign in or paste a key. Image, speech and search providers are under</span>{" "}
          <Link href={shellPath("/dashboard/media-providers/image")} className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">Media providers</Link>
          <span>.</span>
        </p>
      </div>

      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative w-full md:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={searchRef} type="search" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search providers" aria-label="Search providers to add" />
        </div>
        <SegmentedControl ariaLabel="Filter by sign-in type" options={METHOD_OPTIONS} value={method} onChange={(next) => { setMethod(next); setShowAll(false); }} />
      </div>

      {matching.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            compact
            title="No provider matches"
            description="If it has an OpenAI- or Anthropic-compatible API, add it as a custom provider."
            action={(
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => { setQuery(""); setMethod("all"); }}>Clear search</Button>
                <Button type="button" size="sm" onClick={() => onAddCustom("openai")}>Add custom</Button>
              </div>
            )}
          />
        </div>
      ) : (
        <ul className="-mx-2.5 grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((entry) => (
            <li key={entry.id} className="min-w-0">
              {connectedIds.has(entry.id) ? (
                <Link href={shellPath(`/dashboard/providers/${entry.id}`)} className={TILE_CLASS}>
                  <EntryText entry={entry} detail="Already connected" />
                </Link>
              ) : (
                <button type="button" className={`w-full cursor-pointer ${TILE_CLASS}`} onClick={() => (entry.dialect ? onAddCustom(entry.dialect) : onOpen(entry))}>
                  <EntryText entry={entry} detail={entry.detail || describeMethods(entry)} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {visible.length < matching.length ? (
        <Button type="button" variant="outline" className="self-start" onClick={() => setShowAll(true)}>{`Show all ${matching.length}`}</Button>
      ) : null}
    </section>
  );
}

ProviderCatalogue.propTypes = {
  connectedIds: PropTypes.instanceOf(Set).isRequired,
  searchRef: PropTypes.object,
  onOpen: PropTypes.func.isRequired,
  onAddCustom: PropTypes.func.isRequired,
};
