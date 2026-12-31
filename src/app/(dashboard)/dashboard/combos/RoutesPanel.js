"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronDown, Search, X } from "lucide-react";

import { ConfirmModal, Select } from "@/shared/components";
import EmptyState from "@/shared/components/EmptyState";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { notify } from "@/store/notificationStore";
import { STRATEGIES, effectiveStrategy, strategyMeta } from "./routeOptions";
import RoutePricingModal from "./RoutePricingModal";
import RouteRow from "./RouteRow";
import RouteTestResult from "./RouteTestResult";

const SORTS = [
  { value: "brand", label: "Sort by brand" },
  { value: "name", label: "Sort by name" },
  { value: "used", label: "Most used first" },
];

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
const lower = (value) => String(value || "").toLowerCase();

function GroupHeading({ label }) {
  return (
    <TableRow className="bg-muted/60 hover:bg-muted/60">
      <TableHead colSpan={9} scope="rowgroup" className="h-8 font-medium text-foreground">{label}</TableHead>
    </TableRow>
  );
}

GroupHeading.propTypes = { label: PropTypes.string.isRequired };

export default function RoutesPanel({ data, context, tests, onTest, onEdit, onCreate }) {
  const { routes, publishedIds, brands, strategies, defaultStrategy, canEditPricing, usage, connections } = data;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [brand, setBrand] = useState("all");
  const [sort, setSort] = useState("brand");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [publishingId, setPublishingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [pricingRoute, setPricingRoute] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [closedTests, setClosedTests] = useState(() => new Set());
  const { copy } = useCopyToClipboard();
  const shellPath = useShellPath();

  const routeBrands = useMemo(
    () => [...new Set(routes.map((route) => String(route.modelProvider || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [routes],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = routes.filter((route) => {
      const published = publishedIds.has(route.id);
      if (status === "published" && !published) return false;
      if (status === "off" && published) return false;
      if (brand !== "all" && lower(route.modelProvider) !== lower(brand)) return false;
      return !needle || [route.name, route.modelProvider, ...(route.models || [])].some((value) => lower(value).includes(needle));
    });
    return list.sort((a, b) => {
      // What clients can call comes first; the chosen order applies inside each group.
      const group = Number(publishedIds.has(b.id)) - Number(publishedIds.has(a.id));
      if (group) return group;
      if (sort === "brand") return lower(a.modelProvider).localeCompare(lower(b.modelProvider)) || byName(a, b);
      if (sort === "used") return (usage?.get(b.name)?.requests || 0) - (usage?.get(a.name)?.requests || 0) || byName(a, b);
      return byName(a, b);
    });
  }, [routes, publishedIds, query, status, brand, sort, usage]);

  if (routes.length === 0) {
    const ready = connections.some((connection) => connection.isActive !== false);
    return (
      <div className="rounded-lg border border-border bg-card">
        <EmptyState
          icon="route"
          title={ready ? "Give your models a name to call" : "Connect a provider first"}
          description={
            ready
              ? "A route is a public model name with an ordered list of upstream models behind it. Clients only see routes you publish."
              : "A route sends requests on to the models of a provider. Once one is connected, you can create routes from its models."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {ready ? <Button onClick={onCreate}>Create route</Button> : null}
              <Button asChild variant={ready ? "outline" : "default"}>
                <Link href={shellPath("/dashboard/providers")}>{ready ? "Pick from a provider's models" : "Connect a provider"}</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const selected = routes.filter((route) => selectedIds.has(route.id));
  const allVisible = visible.length > 0 && visible.every((route) => selectedIds.has(route.id));
  const filtered = Boolean(query.trim()) || status !== "all" || brand !== "all";
  const visiblePublished = visible.filter((route) => publishedIds.has(route.id)).length;
  const grouped = visiblePublished > 0 && visiblePublished < visible.length;
  const publishedCount = routes.filter((route) => publishedIds.has(route.id)).length;

  const runBulk = async (work) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    runBulk(async () => {
      const removed = await data.deleteRoutes(deleting.map((route) => route.id));
      setSelectedIds((current) => new Set([...current].filter((id) => !removed.has(id))));
      setDeleting(null);
    });

  const setStrategyForSelected = (value) =>
    runBulk(async () => {
      if (await data.patchStrategy(selected.map((route) => route.name), { fallbackStrategy: value })) {
        notify.success(`${strategyMeta(value).label} set for ${selected.length === 1 ? selected[0].name : `${selected.length} routes`}`);
      }
    });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-60 sm:max-w-xs">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search routes, brands or members"
            aria-label="Search routes"
            className="pl-9"
          />
        </div>
        <SegmentedControl
          ariaLabel="Filter by status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: `All ${routes.length}` },
            { value: "published", label: `Published ${publishedCount}` },
            { value: "off", label: `Off ${routes.length - publishedCount}` },
          ]}
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-auto">
          {filtered ? (
            <Button
              variant="ghost"
              onClick={() => {
                setQuery("");
                setStatus("all");
                setBrand("all");
              }}
            >
              Clear filters
            </Button>
          ) : null}
          {routeBrands.length > 1 ? (
            <Select
              aria-label="Filter by brand"
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
              options={[{ value: "all", label: "All brands" }, ...routeBrands.map((name) => ({ value: name, label: name }))]}
            />
          ) : null}
          <Select aria-label="Sort routes" value={sort} onChange={(event) => setSort(event.target.value)} options={SORTS} />
        </div>
      </div>

      {selected.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2" role="toolbar" aria-label="Actions for selected routes">
          <p className="mr-2 text-sm font-semibold">{`${selected.length} selected`}</p>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => runBulk(() => data.togglePublished(selected, true))}>Publish</Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => runBulk(() => data.togglePublished(selected, false))}>Unpublish</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={busy}>Set routing <ChevronDown /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              {STRATEGIES.map((item) => (
                <DropdownMenuItem key={item.value} onSelect={() => setStrategyForSelected(item.value)}>{item.label}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" className="text-destructive" disabled={busy} onClick={() => setDeleting(selected)}>Delete</Button>
          <Button variant="ghost" size="sm" disabled={busy} className="ml-auto" onClick={() => setSelectedIds(new Set())}>Clear selection</Button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allVisible}
                  onCheckedChange={() => setSelectedIds(allVisible ? new Set() : new Set(visible.map((route) => route.id)))}
                  aria-label="Select all shown routes"
                />
              </TableHead>
              <TableHead>Route</TableHead>
              <TableHead className="max-md:hidden">Order</TableHead>
              <TableHead className="max-md:hidden">Routing</TableHead>
              <TableHead className="@max-[74rem]:hidden">Capabilities</TableHead>
              <TableHead numeric className="max-md:hidden @max-[56rem]:hidden" title="Requests that called this name in the last 24 hours">Requests, 24h</TableHead>
              <TableHead numeric className="max-md:hidden" title="Input and output, US dollars per million tokens">Rate in / out</TableHead>
              <TableHead className="max-md:px-1">Published</TableHead>
              <TableHead className="max-md:pl-0 max-md:pr-2"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((route, index) => {
              const test = tests[route.id];
              return (
                <Fragment key={route.id}>
                  {grouped && index === 0 ? <GroupHeading label={`Published ${visiblePublished}`} /> : null}
                  {grouped && index === visiblePublished ? <GroupHeading label={`Off ${visible.length - visiblePublished}`} /> : null}
                  <RouteRow
                    route={route}
                    brand={brands.find((item) => lower(item.name) === lower(route.modelProvider))}
                    context={context}
                    saved={strategies[route.name]}
                    used={usage ? usage.get(route.name) || { requests: 0 } : null}
                    defaultStrategy={defaultStrategy}
                    published={publishedIds.has(route.id)}
                    publishing={busy || publishingId === route.id}
                    selected={selectedIds.has(route.id)}
                    testing={Boolean(test?.testing)}
                    canEditPricing={canEditPricing}
                    onSelect={() =>
                      setSelectedIds((current) => {
                        const next = new Set(current);
                        if (!next.delete(route.id)) next.add(route.id);
                        return next;
                      })
                    }
                    onPublish={async (next) => {
                      setPublishingId(route.id);
                      await data.togglePublished(route, next);
                      setPublishingId("");
                    }}
                    onEdit={(tab) => onEdit(route, tab)}
                    onEditRate={() => setPricingRoute(route)}
                    onStrategyChange={(patch) => data.patchStrategy(route.name, patch)}
                    onThinkingChange={(mode) => data.setThinking(route, mode)}
                    onTest={() => {
                      setClosedTests((current) => new Set([...current].filter((id) => id !== route.id)));
                      const saved = strategies[route.name];
                      onTest(route, { strategy: effectiveStrategy(saved, defaultStrategy), judgeModel: saved?.judgeModel || "" });
                    }}
                    onCopy={() => {
                      copy(route.name);
                      notify.success(`Copied ${route.name}`);
                    }}
                    onDelete={() => setDeleting([route])}
                  />
                  {test && !closedTests.has(route.id) ? (
                    <TableRow>
                      <TableCell colSpan={9} className="whitespace-normal bg-muted/50">
                        <div className="flex items-start justify-between gap-4 md:pl-10">
                          <RouteTestResult test={test} context={context} />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Close test result"
                            disabled={test.testing}
                            onClick={() => setClosedTests((current) => new Set(current).add(route.id))}
                          >
                            <X />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
        {visible.length === 0 ? (
          <EmptyState compact title="No routes match" description="Try another search, or clear the filters." />
        ) : null}
      </div>

      {pricingRoute ? (
        <RoutePricingModal route={pricingRoute} onClose={() => setPricingRoute(null)} onSave={(change) => data.savePricing(pricingRoute, change)} />
      ) : null}

      <ConfirmModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title={deleting?.length === 1 ? "Delete route" : "Delete routes"}
        message={
          deleting?.length === 1
            ? `Requests for ${deleting[0].name} will fail once it is deleted. This can't be undone.`
            : `Requests for these ${deleting?.length || 0} routes will fail once they are deleted. This can't be undone.`
        }
        confirmText={deleting?.length === 1 ? "Delete route" : "Delete routes"}
      />
    </div>
  );
}

RoutesPanel.propTypes = {
  data: PropTypes.object.isRequired,
  context: PropTypes.object.isRequired,
  tests: PropTypes.object.isRequired,
  onTest: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onCreate: PropTypes.func.isRequired,
};
