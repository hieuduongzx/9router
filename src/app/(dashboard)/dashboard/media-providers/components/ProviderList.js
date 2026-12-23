"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight, Search } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { Input } from "@/shared/components/ui/input";
import { Switch } from "@/shared/components/ui/switch";
import { cn } from "@/shared/utils/cn";
import { describeProvider } from "./useMediaProviders";

const SEARCH_FROM = 9;
const TONES = { success: "text-muted-foreground", warning: "text-warning", error: "text-destructive" };

function Logo({ provider }) {
  return (
    <ProviderIcon
      providerId={provider.id}
      alt=""
      size={28}
      className="size-7 shrink-0 rounded-sm bg-secondary object-contain text-foreground"
      fallbackText={provider.textIcon || provider.name.slice(0, 2).toUpperCase()}
    />
  );
}

Logo.propTypes = { provider: PropTypes.object.isRequired };

function ConnectedRow({ item, href, onToggle, toggling }) {
  const { provider, accounts, on, health } = item;
  return (
    <li className="relative flex min-w-0 items-center gap-3 px-4 py-3 has-[a:hover]:bg-muted/50 sm:px-6">
      <Logo provider={provider} />
      <div className="min-w-0 flex-1">
        {/* The link covers the row; the switch sits above it. */}
        <Link
          href={href}
          className={cn(
            "block truncate text-sm font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-ring/60",
            on ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {provider.name}
        </Link>
        <div className="flex min-w-0 flex-wrap gap-x-2 text-[13px] text-muted-foreground">
          {provider.isCustom ? <span>Custom</span> : null}
          {accounts > 0 ? <span>{accounts === 1 ? "1 account" : `${accounts} accounts`}</span> : null}
          {on ? <span className={cn("min-w-0 break-words", TONES[health?.tone])}>{health?.label}</span> : <span>Off</span>}
        </div>
      </div>
      {accounts > 0 ? (
        <Switch checked={on} disabled={toggling} onCheckedChange={onToggle} aria-label={`Use ${provider.name}`} className="relative z-10" />
      ) : null}
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </li>
  );
}

ConnectedRow.propTypes = {
  item: PropTypes.object.isRequired,
  href: PropTypes.string.isRequired,
  onToggle: PropTypes.func.isRequired,
  toggling: PropTypes.bool,
};

/** Providers of one kind: the ones in use first, each with its switch, then the ones to add. */
export default function ProviderList({ providers, connections, hrefFor, onToggle, togglingId }) {
  const [query, setQuery] = useState("");
  const items = providers.map((provider) => describeProvider(provider, connections));
  const connected = items.filter((item) => item.connected);
  const others = items.filter((item) => !item.connected);
  const needle = query.trim().toLowerCase();
  const shown = needle ? others.filter((item) => item.provider.name.toLowerCase().includes(needle)) : others;

  return (
    <div className="flex min-w-0 flex-col gap-10">
      <section>
        <h2 className="mb-3 text-base font-semibold">Connected</h2>
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {connected.length > 0 ? (
            <ul className="divide-y divide-border">
              {connected.map((item) => (
                <ConnectedRow
                  key={item.provider.id}
                  item={item}
                  href={hrefFor(item.provider)}
                  toggling={togglingId === item.provider.id}
                  onToggle={(next) => onToggle(item.provider, next)}
                />
              ))}
            </ul>
          ) : (
            <EmptyState compact title="Nothing connected yet" description="Pick a provider below and add an account to it." />
          )}
        </div>
      </section>

      {others.length > 0 ? (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Add a provider</h2>
            {others.length >= SEARCH_FROM ? (
              <div className="relative w-full sm:w-60">
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a provider" aria-label="Find a provider" className="pl-9" />
              </div>
            ) : null}
          </div>
          {shown.length > 0 ? (
            <ul className="grid grid-cols-1 gap-x-8 border-t border-border sm:grid-cols-2 lg:grid-cols-3">
              {shown.map(({ provider }) => (
                <li key={provider.id} className="min-w-0 border-b border-border">
                  <Link
                    href={hrefFor(provider)}
                    className="flex min-w-0 items-center gap-3 rounded-sm px-1 py-3 outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/60"
                  >
                    <Logo provider={provider} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{provider.name}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-muted-foreground">No provider has that name.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}

ProviderList.propTypes = {
  providers: PropTypes.array.isRequired,
  connections: PropTypes.array.isRequired,
  hrefFor: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired,
  togglingId: PropTypes.string,
};
