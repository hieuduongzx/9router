"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { Check, Copy, Scale, Search, X } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import ModelRate, { DiscountBadge } from "@/shared/components/ModelRate";
import LegacySelect from "@/shared/components/Select";
import Tooltip from "@/shared/components/Tooltip";
import { Button } from "@/shared/components/ui/button";
import { Icon } from "@/shared/components/ui/icon";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { MODEL_CAPABILITIES } from "@/shared/utils/comboModelConfig";
import { cn } from "@/shared/utils/cn";
import { formatContext, formatRate } from "@/shared/utils/rates";
import { usePublicSession } from "./usePublicSession";

const COMPARE_MAX = 4;
const number = (value) => (value == null || value === "" ? null : Number(value));
const providerOf = (model) => String(model.provider || "").trim();
const capabilitiesOf = (model) => MODEL_CAPABILITIES.filter(([key]) => model.capabilities?.[key]);

const SORTS = {
  provider: { label: "By provider", read: (model) => `${providerOf(model)} ${model.id}`.toLowerCase() },
  input: { label: "Cheapest input", read: (model) => number(model.pricing?.input) },
  output: { label: "Cheapest output", read: (model) => number(model.pricing?.output) },
  context: { label: "Largest context", read: (model) => -(Number(model.capabilities?.contextWindow) || 0) || null },
};

function compare(a, b) {
  // Unpriced models stay last.
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  return a < b ? -1 : a > b ? 1 : 0;
}

function Features({ model }) {
  const list = capabilitiesOf(model);
  if (!list.length) return <span className="text-muted-foreground">Text</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {list.map(([key, label, icon]) => (
        <Tooltip key={key} text={label}>
          <span role="img" aria-label={label} className="inline-flex size-5 items-center justify-center rounded-xs border border-white/8 bg-white/6 text-muted-foreground">
            <Icon name={icon} className="size-3" />
          </span>
        </Tooltip>
      ))}
    </span>
  );
}
Features.propTypes = { model: PropTypes.object.isRequired };

const RATES = [
  ["Input", "input"],
  ["Output", "output"],
  ["Cache read", "cached"],
  ["Cache write", "cache_creation"],
];

const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1.35fr)_4.25rem_repeat(4,4.75rem)_1.75rem] lg:items-center lg:gap-x-3";

function ModelRow({ model, picked, full, onPick, copied, onCopy }) {
  return (
    <li className={cn("rounded-md bg-card px-3.5 py-3 text-sm transition-colors duration-150 hover:bg-secondary lg:py-2.5", picked && "bg-secondary ring-1 ring-inset ring-white/20", COLUMNS)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-5" />
        <span className="min-w-0 truncate font-semibold" title={model.id} data-i18n-skip="true">{model.id}</span>
        <DiscountBadge percent={model.discount} />
        <button
          type="button"
          onClick={() => onCopy(model.id, model.id)}
          aria-label={`Copy model ID ${model.id}`}
          title="Copy model ID"
          className="touch-target shrink-0 rounded-xs p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5"
        >
          {copied === model.id ? <Check className="text-success" /> : <Copy />}
        </button>
      </div>
      <div className="max-lg:mt-2.5"><Features model={model} /></div>
      <div className="hidden text-right tabular-nums text-muted-foreground lg:block">{formatContext(model.capabilities?.contextWindow)}</div>
      <dl className="mt-3 grid grid-cols-4 gap-2 lg:contents">
        {RATES.map(([label, field]) => (
          <div key={field} className="tabular-nums lg:text-right">
            <dt className="text-xs text-muted-foreground lg:sr-only">{label}</dt>
            <dd className={field === "input" || field === "output" ? "font-medium" : "text-muted-foreground"}>
              {model.pricing?.[field] == null ? <span className="text-muted-foreground">–</span> : <ModelRate model={model} field={field} />}
            </dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        aria-pressed={picked}
        disabled={full && !picked}
        onClick={() => onPick(model.id)}
        aria-label={`Compare ${model.id}`}
        title={full && !picked ? `Compare up to ${COMPARE_MAX} models` : "Compare"}
        className={cn(
          "hidden size-6 items-center justify-center justify-self-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 lg:flex [&_svg]:size-3.5",
          picked ? "bg-live text-live-foreground" : "text-muted-foreground hover:bg-white/8 hover:text-foreground",
        )}
      >
        {picked ? <Check /> : <Scale />}
      </button>
    </li>
  );
}
ModelRow.propTypes = { model: PropTypes.object.isRequired, picked: PropTypes.bool, full: PropTypes.bool, onPick: PropTypes.func, copied: PropTypes.string, onCopy: PropTypes.func };

/** Picked models side by side. The lowest price in a row is marked. */
function CompareTable({ models, onRemove }) {
  const columns = { gridTemplateColumns: `8rem repeat(${models.length}, minmax(0, 1fr))` };
  return (
    <div role="region" aria-label="Comparison" className="mb-6 hidden rounded-md border border-white/12 bg-card p-4 text-sm lg:block">
      <div className="grid gap-x-4 border-b pb-3" style={columns}>
        <span className="text-muted-foreground">Comparing</span>
        {models.map((model) => (
          <span key={model.id} className="flex min-w-0 items-center gap-2">
            <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-5" />
            <span className="min-w-0 truncate font-semibold" data-i18n-skip="true">{model.id}</span>
            <button type="button" onClick={() => onRemove(model.id)} aria-label={`Remove ${model.id}`} className="ml-auto rounded-xs p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><X className="size-3.5" /></button>
          </span>
        ))}
      </div>
      {RATES.map(([label, field]) => {
        const values = models.map((model) => number(model.pricing?.[field]));
        const known = values.filter((value) => value !== null);
        const best = new Set(known).size > 1 ? Math.min(...known) : null;
        return (
          <div key={field} className="grid gap-x-4 border-b py-2" style={columns}>
            <span className="text-muted-foreground">{label}</span>
            {values.map((value, index) => (
              <span key={models[index].id} className={cn("tabular-nums", value !== null && value === best && "font-semibold text-success")}>{value === null ? "–" : formatRate(value)}</span>
            ))}
          </div>
        );
      })}
      <div className="grid gap-x-4 border-b py-2" style={columns}>
        <span className="text-muted-foreground">Context</span>
        {models.map((model) => <span key={model.id} className="tabular-nums">{formatContext(model.capabilities?.contextWindow)}</span>)}
      </div>
      <div className="grid gap-x-4 pt-2.5" style={columns}>
        <span className="text-muted-foreground">Features</span>
        {models.map((model) => <Features key={model.id} model={model} />)}
      </div>
    </div>
  );
}
CompareTable.propTypes = { models: PropTypes.array.isRequired, onRemove: PropTypes.func.isRequired };

/**
 * The published list: search, filter by feature, sort, compare. `limit` shows
 * the first rows until the reader asks for all of them.
 */
export default function ModelExplorer({ models, loading, error, heading, limit = 0, initialQuery = "" }) {
  const { copied, copy } = useCopyToClipboard();
  const { isAdmin } = usePublicSession();
  const [query, setQuery] = useState(initialQuery);
  const [provider, setProvider] = useState("");
  const [features, setFeatures] = useState([]);
  const [sort, setSort] = useState("provider");
  const [expanded, setExpanded] = useState(false);
  const [picked, setPicked] = useState([]);

  const providers = useMemo(() => [...new Set(models.map(providerOf).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [models]);
  // Only offer filters that would leave something and hide something.
  const offered = useMemo(
    () => MODEL_CAPABILITIES.filter(([key]) => {
      const having = models.filter((model) => model.capabilities?.[key]).length;
      return having > 0 && having < models.length;
    }),
    [models],
  );
  const matching = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const { read } = SORTS[sort];
    return models
      .filter((model) =>
        (!provider || providerOf(model) === provider)
        && features.every((key) => model.capabilities?.[key])
        && (!needle || `${model.id} ${providerOf(model)}`.toLowerCase().includes(needle)))
      .sort((a, b) => compare(read(a), read(b)) || a.id.localeCompare(b.id));
  }, [models, query, provider, features, sort]);

  const filtered = Boolean(query.trim() || provider || features.length);
  const shown = limit && !expanded && !filtered ? matching.slice(0, limit) : matching;
  const compared = picked.map((id) => models.find((model) => model.id === id)).filter(Boolean);
  const togglePick = (id) => setPicked((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id].slice(0, COMPARE_MAX)));
  const toggleFeature = (key) => setFeatures((current) => (current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]));
  const reset = () => {
    setQuery("");
    setProvider("");
    setFeatures([]);
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          {heading ? <h2 id="models-title" className="text-sm font-semibold">{heading}</h2> : null}
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {loading ? "Loading prices" : models.length === 0 ? null : <><span>{`Showing ${shown.length} of ${models.length} models`}</span>. <span>Prices per 1M tokens.</span></>}
          </p>
        </div>
        {/* Nothing to search until something is published. */}
        <div className={cn("grid grid-cols-2 gap-2 sm:flex", !loading && models.length === 0 && "hidden sm:hidden")}>
          <LegacySelect aria-label="Provider" value={provider} onChange={(event) => setProvider(event.target.value)} options={[{ value: "", label: "All providers" }, ...providers.map((name) => ({ value: name, label: name }))]} className="sm:w-44" />
          <LegacySelect aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)} options={Object.entries(SORTS).map(([value, { label }]) => ({ value, label }))} className="sm:w-44" />
          <label className="relative col-span-2 block sm:w-44">
            <span className="sr-only">Search models</span>
            <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="pl-8" />
          </label>
        </div>
      </div>

      {offered.length ? (
        <div role="group" aria-label="Filter by feature" className="mt-4 flex flex-wrap gap-1.5">
          {offered.map(([key, label, icon]) => {
            const on = features.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => toggleFeature(key)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-sm border px-2 text-xs font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring max-md:h-8",
                  on ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:border-input hover:text-foreground",
                )}
              >
                <Icon name={icon} className="size-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="mt-6">
        {compared.length ? <CompareTable models={compared} onRemove={togglePick} /> : null}
        {loading ? (
          <div className="grid gap-1.5" role="status" aria-label="Loading models">
            {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-11 rounded-md" />)}
          </div>
        ) : error ? (
          <EmptyState title="The prices did not load" description={`${error}. Reload the page to try again.`} action={<Button variant="outline" onClick={() => window.location.reload()}>Reload page</Button>} />
        ) : models.length === 0 ? (
          <EmptyState
            icon="tag"
            title="No models are published yet"
            description="Prices appear here as soon as the administrator publishes a model."
            action={
              <Button asChild variant="outline">
                {isAdmin ? <a href="/admin/router">Publish a model</a> : <Link href="/ranking">See what people call</Link>}
              </Button>
            }
          />
        ) : matching.length === 0 ? (
          <EmptyState title="No model matches" description="Try a shorter name, or clear the filters." action={<Button variant="outline" onClick={reset}>Clear filters</Button>} />
        ) : (
          <>
            <div aria-hidden className={cn("mb-1.5 hidden rounded-md bg-muted px-3.5 py-1.5 text-xs text-muted-foreground", COLUMNS)}>
              <span>Model</span>
              <span>Features</span>
              <span className="text-right">Context</span>
              {RATES.map(([label]) => <span key={label} className="text-right">{label}</span>)}
              <span />
            </div>
            <ul className="grid gap-1.5">
              {shown.map((model) => (
                <ModelRow key={model.id} model={model} picked={picked.includes(model.id)} full={picked.length >= COMPARE_MAX} onPick={togglePick} copied={copied} onCopy={copy} />
              ))}
            </ul>
            {shown.length < matching.length ? (
              <Button variant="outline" className="mt-4 w-full" onClick={() => setExpanded(true)}>
                {`Show ${matching.length - shown.length} more`}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

ModelExplorer.propTypes = {
  models: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  error: PropTypes.string,
  heading: PropTypes.string,
  limit: PropTypes.number,
  initialQuery: PropTypes.string,
};
