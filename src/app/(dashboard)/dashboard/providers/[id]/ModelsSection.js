"use client";

import { useRef, useState } from "react";
import PropTypes from "prop-types";
import { Ban, Download, Ellipsis, ExternalLink, FlaskConical, Plus, RefreshCw, RotateCcw, Search } from "lucide-react";
import { ConfirmModal, EmptyState } from "@/shared/components";
import SelectionBar from "@/shared/components/SelectionBar";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { useModelCaps } from "@/shared/hooks/useModelCaps";
import { getRelativeTime } from "@/shared/utils";
import AddCustomModelModal from "./AddCustomModelModal";
import ModelRow from "./ModelRow";

const PAGE_SIZE = 15;

/** OpenCode refuses models hosted in China until the workspace allows them; link to that switch. */
function regionSettingsUrl(message) {
  if (!/RegionError|hosted in China|regionNotAllowed/i.test(message)) return null;
  const link = message.match(/https:\/\/opencode\.ai\/workspace\/[^\s"')]+/)?.[0];
  if (link) return link.endsWith("/go") ? link : `${link}/go`;
  const workspace = message.match(/wrk_[0-9A-Za-z]+/)?.[0];
  return workspace ? `https://opencode.ai/workspace/${workspace}/go` : "https://opencode.ai";
}

function ModelsAlert({ variant = "destructive", message }) {
  if (!message) return null;
  const regionUrl = regionSettingsUrl(message);
  return (
    <Alert variant={variant} className="mx-4 mb-4 w-auto sm:mx-5">
      <AlertDescription>
        <p className="max-w-full break-words">{message}</p>
        {regionUrl ? (
          <a href={regionUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium underline underline-offset-4">
            Allow models hosted in China<ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

ModelsAlert.propTypes = { variant: PropTypes.string, message: PropTypes.string };

/** The chat models of one provider: search, copy, test, and choose which are offered. */
export default function ModelsSection({ provider, traits, models }) {
  const { providerId } = provider;
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [showDisabled, setShowDisabled] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirmDisableAll, setConfirmDisableAll] = useState(false);
  const [selection, setSelection] = useState(() => new Set());
  const [confirmRemove, setConfirmRemove] = useState(false);
  const listRef = useRef(null);
  const { copied, copy } = useCopyToClipboard();
  const { getCaps } = useModelCaps();

  const { rows, enabledIds, disabledModels, suggestions, hasCatalog } = models;
  const needle = query.trim().toLowerCase();
  const matching = needle ? rows.filter((row) => `${row.callName} ${row.name}`.toLowerCase().includes(needle)) : rows;
  const visible = showAll ? matching : matching.slice(0, PAGE_SIZE);
  const testsBusy = models.testingAll || models.testingIds.size > 0;
  const canSelect = rows.length > 1;
  // A search hides rows, never the ones already picked, so models from several searches add up.
  const selected = rows.filter((row) => selection.has(row.key));
  const selectedBuiltIn = selected.filter((row) => row.source === "builtIn");
  const selectedCustom = selected.filter((row) => row.source !== "builtIn");
  const allMatching = matching.length > 0 && matching.every((row) => selection.has(row.key));
  const clearSelection = () => setSelection(new Set());
  const toggleSelected = (key) =>
    setSelection((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <div className="flex min-w-0 flex-col gap-4">
    <section ref={listRef} aria-labelledby={`models-${providerId}`} className="rounded-lg border bg-card">
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div>
          <h2 id={`models-${providerId}`} className="text-base font-semibold">Models</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <span>{rows.length === 0 && models.syncing ? "Loading…" : rows.length === 1 ? "1 model" : `${rows.length} models`}</span>
            {hasCatalog && models.syncedAt ? <span>{` · synced ${getRelativeTime(models.syncedAt)}`}</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasCatalog ? (
            <Button type="button" size="sm" variant="outline" onClick={models.refreshCatalog} disabled={models.syncing}>
              <RefreshCw className={models.syncing ? "animate-spin" : undefined} />Refresh
            </Button>
          ) : traits.isNoAuth ? null : (
            <Button type="button" size="sm" variant="outline" onClick={models.importModels} disabled={!models.canImport || models.importing}>
              <Download className={models.importing ? "animate-pulse" : undefined} />{models.importing ? "Importing…" : "Import from provider"}
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus />Add model</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="icon-sm" variant="ghost" aria-label="More actions for all models"><Ellipsis /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem disabled={!models.canTest || rows.length === 0 || testsBusy} onSelect={() => models.testMany(rows.map((row) => row.id))}>
                <FlaskConical />{`Test all ${rows.length} models`}
              </DropdownMenuItem>
              {hasCatalog ? (
                <DropdownMenuItem disabled={models.importing} onSelect={models.importModels}><Download />Save list as custom models</DropdownMenuItem>
              ) : null}
              {enabledIds.length > 0 || disabledModels.length > 0 ? <DropdownMenuSeparator /> : null}
              {disabledModels.length > 0 ? <DropdownMenuItem onSelect={models.enableAll}><RotateCcw />Enable all</DropdownMenuItem> : null}
              {enabledIds.length > 0 ? <DropdownMenuItem onSelect={() => setConfirmDisableAll(true)}><Ban />Disable all</DropdownMenuItem> : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <ModelsAlert message={models.catalogError} variant="warning" />
      <ModelsAlert message={models.testError} />
      <ModelsAlert message={models.importStatus?.text} variant={models.importStatus?.failed ? "destructive" : "default"} />

      {rows.length > PAGE_SIZE ? (
        <div className="relative mx-4 mb-4 sm:mx-5 sm:max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search models" aria-label="Search models" />
        </div>
      ) : null}

      {rows.length === 0 && models.syncing ? (
        <div className="flex flex-col gap-3 border-t p-4 sm:px-5" aria-busy="true" aria-label="Loading models">
          {[0, 1, 2].map((index) => <Skeleton key={index} className="h-8 w-full" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          compact
          className="border-t"
          title="No models yet"
          description={traits.isNoAuth ? "Add one by the name the provider uses." : models.canImport ? "Import the provider's list, or add a model by name." : "Add a connection first, then import the provider's list or add a model by name."}
        />
      ) : matching.length === 0 ? (
        <EmptyState compact className="border-t" title="No model matches" action={<Button type="button" size="sm" variant="outline" onClick={() => setQuery("")}>Clear search</Button>} />
      ) : (
        <ul className="divide-y border-t">
          {canSelect ? (
            <li className="px-4 py-2.5 sm:px-5">
              <label className="inline-flex cursor-pointer items-center gap-3 text-sm text-muted-foreground">
                <Checkbox
                  data-select-all
                  checked={allMatching ? true : selected.length > 0 ? "indeterminate" : false}
                  onCheckedChange={() => setSelection(allMatching ? new Set() : new Set([...selection, ...matching.map((row) => row.key)]))}
                />
                <span>{needle ? "Select all matches" : "Select all"}</span>
              </label>
            </li>
          ) : null}
          {visible.map((row) => (
            <ModelRow
              key={row.key}
              selected={selection.has(row.key)}
              onSelect={canSelect ? () => toggleSelected(row.key) : undefined}
              callName={row.callName}
              name={row.name}
              caps={getCaps(`${providerId}/${row.id}`)}
              isFree={row.isFree}
              testStatus={models.testResults[row.id]}
              testing={models.testingIds.has(row.id)}
              copied={copied === row.key}
              onCopy={() => copy(row.callName, row.key)}
              onTest={models.canTest ? () => models.testModel(row.id) : undefined}
              onExport={() => models.exportModel(row.id)}
              exporting={models.exportingIds.has(row.id)}
              onDisable={row.source === "builtIn" ? () => models.disable([row.id]) : undefined}
              onRemove={row.source === "builtIn" ? undefined : () => models.removeCustom([row])}
            />
          ))}
        </ul>
      )}
      {matching.length > PAGE_SIZE ? (
        <div className="border-t px-4 py-2 sm:px-5">
          <Button type="button" size="sm" variant="ghost" className="-ml-3" onClick={() => setShowAll((shown) => !shown)} aria-expanded={showAll}>
            {showAll ? "Show fewer" : `Show all ${matching.length}`}
          </Button>
        </div>
      ) : null}

      {disabledModels.length > 0 ? (
        <div className="border-t">
          <div className="px-4 py-2 sm:px-5">
            <Button type="button" size="sm" variant="ghost" className="-ml-3" onClick={() => setShowDisabled((shown) => !shown)} aria-expanded={showDisabled}>
              {showDisabled ? "Hide disabled models" : `Show ${disabledModels.length} disabled`}
            </Button>
          </div>
          {showDisabled ? (
            <ul className="divide-y border-t">
              {disabledModels.map((model) => (
                <li key={model.id} className="flex min-w-0 items-center gap-3 px-4 py-2 sm:px-5">
                  <code className="min-w-0 flex-1 truncate font-mono text-sm text-muted-foreground" title={model.id}>{`${traits.displayAlias}/${model.id}`}</code>
                  <Button type="button" size="sm" variant="outline" onClick={() => models.enable(model.id)}>Enable</Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {suggestions.length > 0 ? (
        <div className="border-t">
          <div className="px-4 py-3 sm:px-5">
            <h3 className="text-sm font-semibold">Free models you can add</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">From the provider&apos;s public list, with at least 200k context.</p>
          </div>
          <ul className="max-h-80 divide-y overflow-y-auto border-t">
            {suggestions.map((model) => (
              <li key={model.id} className="flex min-w-0 items-center gap-3 px-4 py-2 sm:px-5">
                <span className="min-w-0 flex-1">
                  <code className="block truncate font-mono text-sm">{model.id}</code>
                  <span className="text-sm text-muted-foreground">{`${Math.round((model.contextLength || 0) / 1000)}k context`}</span>
                </span>
                <Button type="button" size="sm" variant="outline" onClick={() => models.addCustom(model.id)} aria-label={`Add ${model.id}`}>Add</Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {adding ? (
        <AddCustomModelModal
          storageAlias={traits.storageAlias}
          displayAlias={traits.displayAlias}
          canChooseType={!traits.isCompatible}
          example={traits.isAnthropic ? "claude-sonnet-4-5" : undefined}
          onSave={async (id, options) => {
            const saved = await models.addCustom(id, options);
            if (saved) setAdding(false);
            return saved;
          }}
          onClose={() => setAdding(false)}
        />
      ) : null}
      <ConfirmModal
        isOpen={confirmDisableAll}
        onClose={() => setConfirmDisableAll(false)}
        onConfirm={() => { setConfirmDisableAll(false); models.disable(enabledIds); }}
        title={`Disable all ${enabledIds.length} models?`}
        message="They stop being offered until you enable them again. Custom models stay on."
        confirmText="Disable all"
      />
      <ConfirmModal
        isOpen={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => { setConfirmRemove(false); clearSelection(); models.removeCustom(selectedCustom); }}
        title={selectedCustom.length === 1 ? "Remove this model?" : `Remove ${selectedCustom.length} models?`}
        message="They leave this list and can no longer be called. You can add them again by name."
        confirmText="Remove"
      />
    </section>
    {selected.length > 0 ? (
      <SelectionBar count={selected.length} label="Selected models" listRef={listRef} onClear={clearSelection}>
        {models.canTest ? <Button type="button" variant="outline" disabled={testsBusy} onClick={() => models.testMany(selected.map((row) => row.id))}>Test</Button> : null}
        {selectedBuiltIn.length > 0 ? (
          <Button type="button" variant="outline" onClick={() => { clearSelection(); models.disable(selectedBuiltIn.map((row) => row.id)); }}>Disable</Button>
        ) : null}
        {selectedCustom.length > 0 ? (
          <Button type="button" variant="outline" className="text-destructive" onClick={() => setConfirmRemove(true)}>Remove</Button>
        ) : null}
      </SelectionBar>
    ) : null}
    </div>
  );
}

ModelsSection.propTypes = {
  /** Result of useProviderConnections */
  provider: PropTypes.object.isRequired,
  /** Result of getProviderTraits */
  traits: PropTypes.object.isRequired,
  /** Result of useProviderModels */
  models: PropTypes.object.isRequired,
};
