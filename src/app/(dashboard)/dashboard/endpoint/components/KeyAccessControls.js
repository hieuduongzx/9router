"use client";

import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Plus, Search, X } from "lucide-react";

import { ModelSelectModal, SegmentedControl } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";
import { useImageModels } from "@/shared/hooks/usePlaygroundData";
import { imageModelId } from "@/shared/constants/imageModels";
import { updateSelection } from "./keyAccessDraft";

const SCOPES = [
  { value: "all", label: "All models" },
  { value: "selected", label: "Only chosen" },
];
const SEARCH_FROM = 8;

/**
 * Which models a key may call. A draft only: nothing changes on the server
 * until the key editor is saved. Everyone picks from the published catalog;
 * administrators can also allow provider models, whose APIs are admin-only.
 */
export default function KeyAccessControls({ access, onChange }) {
  const chat = usePublishedModels();
  const images = useImageModels();
  const models = useMemo(() => [
    ...images.models.map(({ id }) => ({ id, provider: "Text to image" })),
    ...chat.models,
  ], [images.models, chat.models]);
  const loading = chat.loading || images.loading;
  const error = chat.error || images.error;
  const { account } = useAuthStatus();
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modelAliases, setModelAliases] = useState({});

  const allowed = useMemo(() => new Set(access.allow.map((entry) => imageModelId(entry) || entry.toLowerCase())), [access.allow]);
  const published = useMemo(() => new Set(models.map((model) => model.id.toLowerCase())), [models]);
  const others = access.allow.filter((entry) => !published.has(imageModelId(entry) || entry.toLowerCase()));
  const needle = query.trim().toLowerCase();
  const visible = models.filter((model) => !needle || `${model.id} ${model.provider}`.toLowerCase().includes(needle));

  const select = (targets, selected) => {
    onChange({ restricted: true, allow: updateSelection(access.allow, targets, selected) });
  };

  const openPicker = async () => {
    setPickerOpen(true);
    try {
      const response = await fetch("/api/models/alias");
      if (response.ok) setModelAliases((await response.json()).aliases || {});
    } catch {
      // Aliases only add shortcuts to the picker; it works without them.
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="key-access">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">Model access</span>
        <SegmentedControl
          ariaLabel="Model access"
          options={SCOPES}
          value={access.restricted ? "selected" : "all"}
          onChange={(scope) => onChange({ ...access, restricted: scope === "selected" })}
        />
      </div>

      {access.restricted ? (
        <>
          <div className="overflow-hidden rounded-lg border">
            {models.length > SEARCH_FROM ? (
              <label className="relative block border-b">
                <span className="sr-only">Search models</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Model or provider"
                  className="rounded-none border-0 pl-9 focus-visible:ring-inset"
                />
              </label>
            ) : null}
            <ul className="max-h-52 divide-y overflow-y-auto">
              {loading ? (
                <li className="p-3"><Skeleton className="h-24" /></li>
              ) : visible.length ? (
                visible.map((model) => {
                  const checked = allowed.has(model.id.toLowerCase());
                  return (
                    <li key={model.id}>
                      <label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-accent">
                        <Checkbox checked={checked} onCheckedChange={(next) => select([{ value: model.id }], next === true)} />
                        <span className="min-w-0 flex-1 break-all font-medium">{model.id}</span>
                        <span className="max-w-[40%] text-right text-xs text-muted-foreground">{model.provider}</span>
                      </label>
                    </li>
                  );
                })
              ) : (
                <li className="px-3 py-4 text-sm text-muted-foreground">
                  {error ? "The model list did not load. Close this dialog and try again." : needle ? "No model matches" : "No models are published yet"}
                </li>
              )}
            </ul>
          </div>

          {error && models.length ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          {others.length && !loading ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Other allowed models">
              {others.map((entry) => (
                <li key={entry} className="flex max-w-full items-center gap-1 rounded-sm bg-secondary pl-2.5 text-sm">
                  <span className="min-w-0 break-all">{entry}</span>
                  <button
                    type="button"
                    onClick={() => select([{ value: entry }], false)}
                    aria-label={`Remove ${entry}`}
                    className="flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
                  >
                    <X aria-hidden className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {account?.role === "admin" ? (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={openPicker}>
              <Plus />
              Add a provider model
            </Button>
          ) : null}

          {access.allow.length === 0 ? (
            <p role="status" className="text-sm text-warning">Nothing is chosen, so this key could not make any call.</p>
          ) : null}
        </>
      ) : null}

      {pickerOpen ? (
        <ModelSelectModal
          isOpen
          onClose={() => setPickerOpen(false)}
          onSelect={(model) => select([model], true)}
          onDeselect={(model) => select([model], false)}
          onSelectBatch={(batch) => select(batch, true)}
          onDeselectBatch={(batch) => select(batch, false)}
          modelAliases={modelAliases}
          title="Allowed routes and models"
          addedModelValues={access.allow}
          closeOnSelect={false}
        />
      ) : null}
    </div>
  );
}

KeyAccessControls.propTypes = {
  access: PropTypes.shape({
    restricted: PropTypes.bool.isRequired,
    allow: PropTypes.arrayOf(PropTypes.string).isRequired,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
};
