"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, RotateCcw, Search } from "lucide-react";

import { getDefaultPricing, getPricingForModel } from "open-sse/providers/pricing.js";
import Badge from "@/shared/components/Badge";
import EmptyState from "@/shared/components/EmptyState";
import { DiscountBadge } from "@/shared/components/ModelRate";
import { ConfirmModal } from "@/shared/components/Modal";
import PricingModal, { RATE_FIELDS, formatRateValue } from "@/shared/components/PricingModal";
import SegmentedControl from "@/shared/components/SegmentedControl";
import Select from "@/shared/components/Select";
import { PageActions } from "@/shared/components/shell/PageTitle";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, ariaSort } from "@/shared/components/ui/table";
import { getProviderAlias } from "@/shared/constants/providers";
import { providerLabel } from "@/shared/utils/providerLabel";
import { cn } from "@/shared/utils/cn";
import { hasOwnRates, readDiscount } from "@/shared/utils/discount";
import { notify } from "@/store/notificationStore";

const NARROW_HIDDEN = { input: "max-sm:hidden", output: "max-sm:hidden", cached: "@max-[60rem]:hidden", reasoning: "@max-[60rem]:hidden", cache_creation: "@max-[60rem]:hidden" };

/** One row per priced model, compared with the rates that ship with the app. */
function buildRows(pricing) {
  const shipped = getDefaultPricing();
  return Object.entries(pricing || {}).flatMap(([provider, models]) =>
    Object.entries(models || {}).map(([model, rates]) => {
      const listed = shipped?.[provider]?.[model];
      const defaults = listed || getPricingForModel(provider, model) || null;
      const changed = RATE_FIELDS.filter(({ id }) => rates?.[id] !== undefined && Number(rates[id]) !== Number(defaults?.[id])).map(({ id }) => id);
      return {
        key: `${provider}/${model}`,
        provider,
        providerName: providerLabel(provider),
        model,
        // An entry that is only a discount is charged from the default rates.
        rates: hasOwnRates(rates) ? rates : { ...defaults, ...rates },
        discount: readDiscount(rates),
        defaults,
        changed,
        longContext: rates?.long_context || null,
        // A row the shipped table doesn't list can only have come from a saved override.
        override: !listed || changed.length > 0 || readDiscount(rates) > 0,
      };
    }),
  );
}

async function requestPricing(path, options) {
  const response = await fetch(path, { cache: "no-store", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function RateCell({ row, field }) {
  const changed = row.override && row.changed.includes(field.id);
  return (
    <TableCell numeric className={NARROW_HIDDEN[field.id]}>
      <span className={cn("block", changed ? "font-semibold" : "text-foreground")}>{formatRateValue(row.rates[field.id])}</span>
      {changed && row.defaults?.[field.id] !== undefined ? (
        <span className="block text-xs text-muted-foreground">
          <span className="sr-only">Default </span>
          <s>{formatRateValue(row.defaults[field.id])}</s>
        </span>
      ) : null}
    </TableCell>
  );
}

/** Rate columns, and the headers that sort them, are folded into the model cell on phones. */
const PHONE_SORTS = [
  { value: "model:asc", label: "Name, A to Z" },
  { value: "model:desc", label: "Name, Z to A" },
  { value: "input:asc", label: "Cheapest input" },
  { value: "input:desc", label: "Most expensive input" },
  { value: "output:asc", label: "Cheapest output" },
  { value: "output:desc", label: "Most expensive output" },
];

/** Two hundred rows is a lot to scroll past; search is the way to a model, not scrolling. */
const FIRST_ROWS = 50;

export default function PricingSettingsPage() {
  const [showAll, setShowAll] = useState(false);
  const [pricing, setPricing] = useState(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(null); // provider ids with a connection that is on
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("");
  const [scope, setScope] = useState("all");
  const [sort, setSort] = useState({ key: "model", direction: "asc" });
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [busy, setBusy] = useState(false);
  const needle = useDeferredValue(query.trim().toLowerCase());

  const load = useCallback(async () => {
    setError("");
    try {
      setPricing(await requestPricing("/api/pricing"));
    } catch (failure) {
      setError(failure.message);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    requestPricing("/api/providers")
      .then(({ connections }) => {
        if (cancelled) return;
        // Rates are stored under the short alias of a provider or its id.
        const ids = (connections || []).filter((item) => item.isActive !== false).flatMap(({ provider: id }) => [id, getProviderAlias(id)]);
        setConnected(new Set(ids));
      })
      .catch(() => {}); // only the filter needs it
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(() => buildRows(pricing), [pricing]);
  const overrides = useMemo(() => rows.filter((row) => row.override).length, [rows]);
  const providers = useMemo(() => {
    const counts = new Map();
    for (const row of rows) counts.set(row.provider, { name: row.providerName, count: (counts.get(row.provider)?.count || 0) + 1 });
    return [...counts.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [rows]);

  const visible = useMemo(() => {
    const sign = sort.direction === "asc" ? 1 : -1;
    return rows
      .filter((row) =>
        (!provider || row.provider === provider)
        && (scope !== "override" || row.override)
        && (scope !== "connected" || connected?.has(row.provider))
        && (!needle || `${row.model} ${row.provider} ${row.providerName}`.toLowerCase().includes(needle)))
      .sort((a, b) => {
        const byName = a.model.localeCompare(b.model) || a.providerName.localeCompare(b.providerName);
        if (sort.key === "model") return sign * byName;
        const left = a.rates[sort.key];
        const right = b.rates[sort.key];
        // Rows without that rate stay last in both directions.
        if (left === undefined || right === undefined) return Number(left === undefined) - Number(right === undefined) || byName;
        return sign * (left - right) || byName;
      });
  }, [rows, provider, scope, connected, needle, sort]);

  const saveRates = async (providerId, model, rates) => {
    // The entry is replaced as a whole, so a discount set in Model Routes is sent along with it.
    const discount = readDiscount(pricing?.[providerId]?.[model]);
    // Only this model is sent: a PATCH of the whole table would turn every default into an override.
    await requestPricing("/api/pricing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [providerId]: { [model]: { ...rates, ...(discount ? { discount } : {}) } } }),
    });
    await load();
    notify.success("Rates saved");
  };

  const reset = async () => {
    setBusy(true);
    const query = resetting.row ? `?provider=${encodeURIComponent(resetting.row.provider)}&model=${encodeURIComponent(resetting.row.model)}` : "";
    try {
      setPricing(await requestPricing(`/api/pricing${query}`, { method: "DELETE" }));
      notify.success(resetting.row ? "Rate reset" : "All rates reset");
      setResetting(null);
    } catch (failure) {
      notify.error(failure.message, "Rates not reset");
    } finally {
      setBusy(false);
    }
  };

  const sortable = (key, label, numeric) => {
    const direction = sort.key === key ? sort.direction : null;
    return (
      <TableHead key={key} numeric={numeric} aria-sort={ariaSort(direction)} className={NARROW_HIDDEN[key]}>
        <TableSortButton
          direction={direction}
          onClick={() => setSort((current) => ({ key, direction: current.key === key && current.direction === "asc" ? "desc" : "asc" }))}
        >
          {label}
        </TableSortButton>
      </TableHead>
    );
  };

  const clearFilters = () => {
    setQuery("");
    setProvider("");
    setScope("all");
  };

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageActions>
        <Button variant="outline" disabled={!overrides} onClick={() => setResetting({ row: null })}>Reset all</Button>
        <Button onClick={() => setEditing({})}><Plus />Add rate</Button>
      </PageActions>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Rates did not load</AlertTitle>
          <AlertDescription>
            <p>{error}</p>
            <Button variant="outline" size="sm" className="mt-1" onClick={load}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {pricing || !error ? (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border p-4 sm:px-6 lg:flex-row lg:items-center">
            <label className="relative block lg:w-72">
              <span className="sr-only">Search rates</span>
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Model or provider" className="pl-9" />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label="Provider"
                value={provider}
                onChange={(event) => setProvider(event.target.value)}
                options={[{ value: "", label: "All providers" }, ...providers.map(([id, item]) => ({ value: id, label: `${item.name} (${item.count})` }))]}
                className="w-52 max-sm:flex-1"
              />
              <Select
                aria-label="Sort by"
                value={`${sort.key}:${sort.direction}`}
                onChange={(event) => {
                  const [key, direction] = event.target.value.split(":");
                  setSort({ key, direction });
                }}
                options={PHONE_SORTS}
                className="w-full sm:hidden"
              />
              <SegmentedControl
                ariaLabel="Which rates"
                value={scope}
                onChange={setScope}
                size="lg"
                options={[{ value: "all", label: "All" }, ...(connected?.size ? [{ value: "connected", label: "Connected" }] : []), { value: "override", label: "Overrides" }]}
              />
            </div>
            <p className="text-sm text-muted-foreground lg:ml-auto" aria-live="polite">
              {pricing ? `${visible.length} of ${rows.length} models, ${overrides} ${overrides === 1 ? "override" : "overrides"}` : ""}
            </p>
          </div>

          {!pricing ? (
            <div className="grid gap-3 p-6" role="status" aria-label="Loading rates">
              {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-11" />)}
            </div>
          ) : visible.length === 0 ? (
            scope === "override" && !overrides ? (
              <EmptyState compact title="No overrides" description="Every model uses its default rate. Edit a model to charge something else." />
            ) : (
              <EmptyState compact title="No model matches" description="Try a shorter name, or clear the filters." action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>} />
            )
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {sortable("model", "Model")}
                  {RATE_FIELDS.map((field) => sortable(field.id, field.label, true))}
                  <TableHead className="max-md:hidden">Source</TableHead>
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(showAll ? visible : visible.slice(0, FIRST_ROWS)).map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="max-w-[18rem] max-sm:max-w-0 max-sm:w-full">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-semibold" title={row.model}>{row.model}</span>
                        <DiscountBadge percent={row.discount} />
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {row.providerName}
                        {row.override ? <span className="font-medium text-foreground md:hidden">, override</span> : null}
                      </span>
                      <span className="mt-1 block text-sm sm:hidden">{`${formatRateValue(row.rates.input)} in, ${formatRateValue(row.rates.output)} out`}</span>
                    </TableCell>
                    {RATE_FIELDS.map((field) => <RateCell key={field.id} row={row} field={field} />)}
                    <TableCell className="max-md:hidden">
                      {row.override ? <Badge variant="outline">Override</Badge> : <span className="text-muted-foreground">Default</span>}
                    </TableCell>
                    <TableCell className="text-right max-sm:pl-0">
                      <span className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn(!row.override && "invisible max-sm:hidden")}
                          disabled={!row.override}
                          onClick={() => setResetting({ row })}
                          aria-label={`Reset ${row.model} to its default rate`}
                          title="Reset to default"
                        >
                          <RotateCcw />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setEditing(row)} aria-label={`Edit rates for ${row.model}`} title="Edit rates">
                          <Pencil />
                        </Button>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {!showAll && visible.length > FIRST_ROWS ? (
            <div className="border-t border-border px-4 py-3 sm:px-6">
              <Button variant="outline" onClick={() => setShowAll(true)}>{`Show all ${visible.length} models`}</Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <section className="max-w-[70ch] text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-foreground">How a request is charged</h2>
        <p className="mt-2">
          Rates are US dollars per million tokens. A request costs its input tokens at the input rate plus its output tokens at the output rate. Tokens read from
          a prompt cache use the cached rate, tokens written to it use the cache write rate, and reasoning tokens use the reasoning rate.
        </p>
        <p className="mt-2">A route that has its own price in Model Routes uses that price instead. A discount set there comes off the rates listed here. New rates apply to new requests; past usage keeps its cost.</p>
      </section>

      {editing ? <PricingModal row={editing} onClose={() => setEditing(null)} onSave={saveRates} /> : null}
      <ConfirmModal
        isOpen={Boolean(resetting)}
        onClose={() => !busy && setResetting(null)}
        onConfirm={reset}
        title={resetting?.row ? "Reset this rate?" : "Reset all rates?"}
        message={
          resetting?.row
            ? `Your rates for ${resetting.row.model} are deleted. New requests are charged at the default rate.`
            : `${overrides} ${overrides === 1 ? "override is" : "overrides are"} deleted, including prices set in Model Routes. New requests are charged at the default rates.`
        }
        confirmText={resetting?.row ? "Reset rate" : "Reset all rates"}
        loading={busy}
      />
    </div>
  );
}
