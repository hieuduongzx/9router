"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowUpRight, Check, Copy, Search } from "lucide-react";

import { EmptyState, PageActions } from "@/shared/components";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import ModelRate, { DiscountBadge } from "@/shared/components/ModelRate";
import LegacySelect from "@/shared/components/Select";
import SegmentedControl from "@/shared/components/SegmentedControl";
import Tooltip from "@/shared/components/Tooltip";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Icon } from "@/shared/components/ui/icon";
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
  ariaSort,
} from "@/shared/components/ui/table";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useImageModels } from "@/shared/hooks/usePlaygroundData";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { MODEL_CAPABILITIES } from "@/shared/utils/comboModelConfig";
import { formatContext } from "@/shared/utils/rates";

const number = (value) => (value == null || value === "" ? null : Number(value));
const providerOf = (model) => String(model.provider || "").trim();
const capabilitiesOf = (model) => MODEL_CAPABILITIES.filter(([key]) => model.capabilities?.[key]);

/** What each sortable column reads, and the direction its first click gives. */
const SORTS = {
  model: { read: (model) => model.id.toLowerCase(), first: "asc" },
  provider: { read: (model) => `${providerOf(model)} ${model.id}`.toLowerCase(), first: "asc" },
  capabilities: { read: (model) => capabilitiesOf(model).length, first: "desc" },
  context: { read: (model) => Number(model.capabilities?.contextWindow) || null, first: "desc" },
  input: { read: (model) => number(model.pricing?.input), first: "asc" },
  output: { read: (model) => number(model.pricing?.output), first: "asc" },
  cached: { read: (model) => number(model.pricing?.cached), first: "asc" },
  cacheWrite: { read: (model) => number(model.pricing?.cache_creation), first: "asc" },
};

const SORT_OPTIONS = [
  { value: "provider:asc", label: "Provider A–Z" },
  { value: "model:asc", label: "Model A–Z" },
  { value: "input:asc", label: "Cheapest input" },
  { value: "input:desc", label: "Most expensive input" },
  { value: "output:asc", label: "Cheapest output" },
  { value: "context:desc", label: "Largest context" },
  { value: "capabilities:desc", label: "Most capabilities" },
];

function compare(a, b, direction) {
  // A missing rate or context stays last in both directions.
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  const order = a < b ? -1 : a > b ? 1 : 0;
  return direction === "asc" ? order : -order;
}

function Capabilities({ model }) {
  const supported = capabilitiesOf(model);
  if (!supported.length) return <span className="text-muted-foreground">Text only</span>;
  return (
    <span className="flex items-center gap-2.5 text-muted-foreground">
      {supported.map(([key, label, icon]) => (
        <Tooltip key={key} text={label}>
          <span role="img" aria-label={label} className="inline-flex"><Icon name={icon} className="size-4" /></span>
        </Tooltip>
      ))}
    </span>
  );
}
Capabilities.propTypes = { model: PropTypes.object.isRequired };

function CopyId({ id, copied, onCopy }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="shrink-0 text-muted-foreground"
      onClick={() => onCopy(id, id)}
      aria-label={`Copy model ID ${id}`}
      title="Copy model ID"
    >
      {copied === id ? <Check className="text-success" /> : <Copy />}
    </Button>
  );
}
CopyId.propTypes = { id: PropTypes.string.isRequired, copied: PropTypes.string, onCopy: PropTypes.func.isRequired };

const KINDS = [
  { value: "chat", label: "Chat" },
  { value: "image", label: "Text to image" },
];

function ImageCatalog({ models, copied, onCopy, admin }) {
  const playground = admin ? "/admin/basic-chat" : "/dashboard/playground";
  return (
    <section aria-labelledby="image-catalog">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="image-catalog" className="text-base font-semibold">Image models</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1 break-all text-xs text-muted-foreground">
          <code>POST /v1/images/generations</code>
          <code>POST /v1/images/edits</code>
          <code>POST /v1/chat/completions</code>
        </div>
      </div>
      <ul className="@container divide-y rounded-lg border bg-card">
        {models.map((model) => (
          <li key={model.id} className="grid min-w-0 items-center gap-x-6 gap-y-3 p-4 @min-[40rem]:grid-cols-[1fr_auto_auto]">
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-medium"><span>{model.name}</span><DiscountBadge percent={model.discount} /></h3>
              <div className="flex items-center gap-1 text-muted-foreground">
                <code className="break-all text-xs">{model.id}</code>
                <CopyId id={model.id} copied={copied} onCopy={onCopy} />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 @min-[40rem]:min-w-44">
              {["input", "output"].map((field) => (
                <div key={field}>
                  <dt className="text-xs text-muted-foreground">{field === "input" ? "Input" : "Output"}</dt>
                  <dd className="text-sm font-medium"><ModelRate model={model} field={field} /></dd>
                </div>
              ))}
            </dl>
            <Button asChild variant="outline">
              <Link href={`${playground}?mode=image&model=${encodeURIComponent(model.id)}`}>Open Playground<ArrowUpRight /></Link>
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">Upload up to 4 images in Playground or send image files to Images Edits. In Chat Completions, include the instructions and inline images in the last user message.</p>
      <p className="mt-1 text-sm text-muted-foreground">Rates are in US dollars per million tokens. You need a key with access to the selected image model.</p>
    </section>
  );
}

export default function ModelsPage() {
  const { models, loading, error } = usePublishedModels();
  const images = useImageModels();
  const [kind, setKind] = useState("chat");
  const { account } = useAuthStatus();
  const { copied, copy } = useCopyToClipboard();
  const shellPath = useShellPath();
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("");
  const [capability, setCapability] = useState("");
  const [sort, setSort] = useState({ key: "provider", direction: "asc" });

  // Rates and publishing are edited in Model Routes, which only administrators can open.
  const routesHref = account?.role === "admin" ? shellPath("/dashboard/combos") : null;

  const providers = useMemo(() => {
    const byName = new Map();
    for (const model of models) {
      const name = providerOf(model);
      if (!name) continue;
      const entry = byName.get(name.toLowerCase()) || { name, count: 0 };
      entry.count += 1;
      byName.set(name.toLowerCase(), entry);
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [models]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const { read } = SORTS[sort.key];
    return models
      .filter(
        (model) =>
          (!provider || providerOf(model).toLowerCase() === provider.toLowerCase()) &&
          (!capability || Boolean(model.capabilities?.[capability])) &&
          (!needle || `${model.id} ${providerOf(model)}`.toLowerCase().includes(needle)),
      )
      .sort((a, b) => compare(read(a), read(b), sort.direction) || a.id.localeCompare(b.id));
  }, [models, query, provider, capability, sort]);

  const reset = () => {
    setQuery("");
    setProvider("");
    setCapability("");
  };

  const sortBy = (key) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: SORTS[key].first },
    );
  const head = (key, label, props) => {
    const direction = sort.key === key ? sort.direction : null;
    return (
      <TableHead aria-sort={ariaSort(direction)} {...props}>
        <TableSortButton direction={direction} onClick={() => sortBy(key)}>{label}</TableSortButton>
      </TableHead>
    );
  };

  const sortValue = `${sort.key}:${sort.direction}`;
  const sortOptions = SORT_OPTIONS.some((option) => option.value === sortValue)
    ? SORT_OPTIONS
    : [{ value: sortValue, label: "Sorted by column" }, ...SORT_OPTIONS];

  const showImages = images.models.length > 0 && (kind === "image" || (!loading && !models.length));
  const picker = images.models.length && models.length ? (
    <SegmentedControl options={KINDS} value={kind} onChange={setKind} ariaLabel="Model type" className="mb-5" size="lg" />
  ) : null;
  if (showImages) {
    const admin = shellPath("/dashboard/models") === "/admin/models";
    return (
      <>
        {routesHref ? (
          <PageActions>
            <Button asChild variant="outline"><Link href="/admin/media-providers/image">Configure image models</Link></Button>
          </PageActions>
        ) : null}
        {picker}
        <ImageCatalog models={images.models} copied={copied} onCopy={copy} admin={admin} />
      </>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>The catalog did not load</AlertTitle>
        <AlertDescription>
          <p>{error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => window.location.reload()}>Reload page</Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <>
      {routesHref ? (
        <PageActions>
          <Button asChild variant="outline">
            <Link href={routesHref}>Edit rates and routes</Link>
          </Button>
        </PageActions>
      ) : null}

      {picker}
      {images.error ? <p role="alert" className="mb-3 text-sm text-destructive">{images.error}</p> : null}
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="grid gap-3 border-b p-4 sm:grid-cols-2 sm:px-6 lg:flex lg:items-center">
          <label className="relative block sm:max-lg:col-span-2 lg:w-72">
            <span className="sr-only">Search models</span>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Model or provider" className="pl-9" />
          </label>
          <LegacySelect
            aria-label="Provider"
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            options={[{ value: "", label: "All providers" }, ...providers.map(({ name, count }) => ({ value: name, label: `${name} (${count})` }))]}
            className="lg:w-44"
          />
          <LegacySelect
            aria-label="Capability"
            value={capability}
            onChange={(event) => setCapability(event.target.value)}
            options={[{ value: "", label: "Any capability" }, ...MODEL_CAPABILITIES.map(([value, label]) => ({ value, label }))]}
            className="lg:w-44"
          />
          <LegacySelect
            aria-label="Sort"
            value={sortValue}
            onChange={(event) => {
              const [key, direction] = event.target.value.split(":");
              setSort({ key, direction });
            }}
            options={sortOptions}
            className="lg:hidden"
          />
          <p className="self-center text-sm text-muted-foreground lg:ml-auto" aria-live="polite">
            {loading ? null : <>{visible.length} <span>of</span> {models.length} <span>models</span></>}
          </p>
        </div>

        {loading ? (
          <div className="grid gap-3 p-6" role="status" aria-label="Loading models">
            {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11" />)}
          </div>
        ) : models.length === 0 ? (
          <EmptyState
            title="No models are published yet"
            description={routesHref
              ? "Create a route and publish it. Its name becomes the model ID people call."
              : "Models appear here as soon as the administrator publishes one."}
            action={routesHref ? <Button asChild variant="outline"><Link href={routesHref}>Open Model Routes</Link></Button> : null}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No model matches"
            description="Try a shorter name, or clear the filters."
            action={<Button variant="outline" onClick={reset}>Clear filters</Button>}
          />
        ) : (
          <>
            <Table containerClassName="max-lg:hidden">
              <TableHeader>
                <TableRow>
                  {head("model", "Model")}
                  {head("capabilities", "Capabilities")}
                  {head("context", "Context", { numeric: true })}
                  {head("input", "Input", { numeric: true })}
                  {head("output", "Output", { numeric: true })}
                  {head("cached", "Cache read", { numeric: true })}
                  {head("cacheWrite", "Cache write", { numeric: true })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((model) => (
                  <TableRow key={model.id}>
                    <TableCell className="max-w-96">
                      <span className="flex min-w-0 items-center gap-3">
                        <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-8" />
                        <span className="min-w-0">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-semibold" title={model.id}>{model.id}</span>
                            <DiscountBadge percent={model.discount} />
                          </span>
                          <span className="block truncate text-sm text-muted-foreground">{model.provider}</span>
                        </span>
                        <CopyId id={model.id} copied={copied} onCopy={copy} />
                      </span>
                    </TableCell>
                    <TableCell><Capabilities model={model} /></TableCell>
                    <TableCell numeric>{formatContext(model.capabilities?.contextWindow)}</TableCell>
                    <TableCell numeric className="font-semibold"><ModelRate model={model} field="input" /></TableCell>
                    <TableCell numeric className="font-semibold"><ModelRate model={model} field="output" /></TableCell>
                    <TableCell numeric className="text-muted-foreground"><ModelRate model={model} field="cached" /></TableCell>
                    <TableCell numeric className="text-muted-foreground"><ModelRate model={model} field="cache_creation" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <ul className="divide-y lg:hidden">
              {visible.map((model) => (
                <li key={model.id} className="px-4 py-4 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-8" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 font-semibold leading-snug"><span className="min-w-0 break-words">{model.id}</span><DiscountBadge percent={model.discount} /></p>
                      <p className="text-sm text-muted-foreground">{model.provider}</p>
                    </div>
                    <CopyId id={model.id} copied={copied} onCopy={copy} />
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
                    {[
                      ["Input", <ModelRate key="input" model={model} field="input" />],
                      ["Output", <ModelRate key="output" model={model} field="output" />],
                      ["Context", formatContext(model.capabilities?.contextWindow)],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3"><Capabilities model={model} /></div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {models.length ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Rates are US dollars per million tokens. Cache read and cache write apply only when a call uses prompt caching.
        </p>
      ) : null}
    </>
  );
}
