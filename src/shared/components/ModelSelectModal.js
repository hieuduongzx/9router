"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Check, Search } from "lucide-react";

import Button from "./Button";
import CapacityBadges from "./CapacityBadges";
import EmptyState from "./EmptyState";
import MemberIcon from "./MemberIcon";
import Modal from "./Modal";
import Select from "./Select";
import { usePickerGroups } from "./modelSelect/usePickerGroups";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { useModelCaps } from "@/shared/hooks/useModelCaps";
import { cn } from "@/shared/utils/cn";
import { matchesSearch, parseSearchQuery } from "@/shared/utils/modelSearchFilter";

const ROUTES = "__routes";
const PAGE = 150;
const NO_ALIASES = {};
const NO_VALUES = [];

const byName = (a, b) => String(a.name).localeCompare(String(b.name));

/** Rows of one provider that match the search. A provider match keeps all its models. */
function matchModels(group, providerId, query, wildcard) {
  if (query.isEmpty) return group.models;
  const providerMatches =
    matchesSearch(group.name, query) ||
    (wildcard &&
      [group.alias, providerId, `${group.alias}/*`].some((text) => text && matchesSearch(text, query)));
  return group.models.filter((model) => {
    if (matchesSearch(model, query)) return true;
    if (!providerMatches) return false;
    return query.negativeTerms.length === 0 || matchesSearch(model, { ...query, positiveTerms: [] });
  });
}

function PickerBody({
  onPick,
  onSelectMany,
  onDeselectMany,
  selectedModel,
  activeProviders,
  modelAliases,
  kindFilter,
  capFilter,
  addedModelValues,
  multiple,
  allowProviderWildcard,
}) {
  const listId = useId();
  const listRef = useRef(null);
  const { getCaps } = useModelCaps();
  const { groups, routes, loading, failed } = usePickerGroups({ activeProviders, modelAliases, kindFilter });
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [cursor, setCursor] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  // Models already chosen when the dialog opened lead their group. Later picks
  // stay where they are, so a row never moves away under the pointer.
  const [initial] = useState(() => new Set(addedModelValues));
  const added = useMemo(() => new Set(addedModelValues), [addedModelValues]);
  const query = useMemo(() => parseSearchQuery(search), [search]);
  const deferredQuery = useDeferredValue(query);

  const sections = useMemo(() => {
    const list = [];
    // Routes are chat targets, so they never belong in a typed or capability picker.
    if (!kindFilter && !capFilter) {
      const models = routes
        .filter((route) => matchesSearch(route.name, deferredQuery))
        .map((route) => ({ id: route.name, name: route.name, value: route.name }));
      if (models.length > 0) list.push({ id: ROUTES, name: "Model routes", models });
    }
    for (const [providerId, group] of Object.entries(groups)) {
      const usable = capFilter
        ? { ...group, models: group.models.filter((model) => getCaps(model.value)?.[capFilter] === true) }
        : group;
      const models = matchModels(usable, providerId, deferredQuery, allowProviderWildcard);
      if (models.length === 0) continue;
      const sorted = [
        ...models.filter((model) => initial.has(model.value)).sort(byName),
        ...models.filter((model) => !initial.has(model.value)).sort(byName),
      ];
      const wildcard = allowProviderWildcard ? `${group.alias || providerId}/*` : null;
      list.push({ id: providerId, name: group.name, models: sorted, wildcard });
    }
    return list;
  }, [groups, routes, deferredQuery, kindFilter, capFilter, getCaps, initial, allowProviderWildcard]);

  // A filtered-out provider would otherwise leave an empty list with no reason shown.
  const activeSource = sections.some((section) => section.id === source) ? source : "";
  const shown = useMemo(
    () => (activeSource ? sections.filter((section) => section.id === activeSource) : sections),
    [sections, activeSource],
  );

  const options = useMemo(
    () =>
      shown.flatMap((section) => [
        ...(section.wildcard
          ? [{ section, isWildcard: true, model: { name: section.wildcard, value: section.wildcard } }]
          : []),
        ...section.models.map((model) => ({ section, model })),
      ]),
    [shown],
  );
  const total = useMemo(() => shown.reduce((sum, section) => sum + section.models.length, 0), [shown]);
  const batch = useMemo(
    () => shown.filter((section) => section.id !== ROUTES).flatMap((section) => section.models.filter((model) => !model.isPlaceholder)),
    [shown],
  );
  const toAdd = batch.filter((model) => !added.has(model.value));
  const toRemove = batch.filter((model) => added.has(model.value));

  const active = Math.min(cursor, options.length - 1);
  const visible = options.slice(0, Math.max(limit, active + 20));

  const restart = () => {
    setCursor(0);
    setLimit(PAGE);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (event) => {
    if (event.nativeEvent.isComposing || options.length === 0) return;
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
    if (step) {
      event.preventDefault();
      setCursor(Math.min(options.length - 1, Math.max(0, active + step)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      onPick(options[active].model);
    }
  };

  const sourceOptions = [
    { value: "", label: "All providers" },
    ...sections.map((section) => ({ value: section.id, label: `${section.name} (${section.models.length})` })),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-5 pb-4 sm:px-6">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={options.length > 0 ? `${listId}-${active}` : undefined}
            aria-label="Search models"
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              restart();
            }}
            onKeyDown={onKeyDown}
            placeholder="Model or provider"
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Provider"
          className="sm:hidden"
          value={activeSource}
          onChange={(event) => {
            setSource(event.target.value);
            restart();
          }}
          options={sourceOptions}
        />
        <p className="text-[13px] text-muted-foreground max-sm:hidden">
          Leave words out with a minus, as in <code className="font-mono text-foreground">claude -haiku</code>, or search by
          pattern with <code className="font-mono text-foreground">/regex/</code>.
        </p>
      </div>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Providers" className="w-52 shrink-0 overflow-y-auto border-r border-border p-2 max-sm:hidden">
          {[{ id: "", name: "All providers", count: sections.reduce((sum, section) => sum + section.models.length, 0) },
            ...sections.map((section) => ({ id: section.id, name: section.name, count: section.models.length }))].map((item) => (
            <button
              key={item.id || "all"}
              type="button"
              aria-pressed={activeSource === item.id}
              onClick={() => {
                setSource(item.id);
                restart();
              }}
              className={cn(
                "flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
                activeSource === item.id ? "bg-accent font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="min-w-0 truncate">{item.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{item.count}</span>
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          {loading ? null : (
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-b border-border px-5 py-1.5 text-[13px] text-muted-foreground sm:px-4">
              <p aria-live="polite">
                <span>{total}</span> <span>{total === 1 ? "model" : "models"}</span>
              </p>
              {multiple && batch.length > 0 ? (
                <div className="flex items-center gap-1">
                  {toAdd.length > 0 ? (
                    <Button type="button" variant="ghost" size="xs" onClick={() => onSelectMany(toAdd)}>
                      <span>Select all</span> <span>{toAdd.length}</span>
                    </Button>
                  ) : null}
                  {toRemove.length > 0 ? (
                    <Button type="button" variant="ghost" size="xs" onClick={() => onDeselectMany(toRemove)}>
                      <span>Deselect</span> <span>{toRemove.length}</span>
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}

          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Models"
            aria-multiselectable={multiple || undefined}
            aria-busy={loading || undefined}
            onScroll={(event) => {
              const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
              if (scrollTop + clientHeight > scrollHeight - 400 && limit < options.length) setLimit((current) => current + PAGE);
            }}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {loading ? (
              <div className="grid gap-2 p-4" role="status" aria-label="Loading models">
                {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-10" />)}
              </div>
            ) : null}

            {failed.length > 0 ? (
              <p role="alert" className="px-5 pt-3 text-[13px] text-destructive sm:px-4">
                Some models could not be loaded. Close this window and open it again to retry.
              </p>
            ) : null}

            {!loading && options.length === 0 ? (
              query.isEmpty ? (
                <EmptyState
                  compact
                  title="Nothing to choose from yet"
                  description={
                    capFilter || kindFilter
                      ? "None of the connected providers offers a model of this type. Connect one under Providers."
                      : "Models appear here once a provider is connected."
                  }
                />
              ) : (
                <EmptyState
                  compact
                  title="No model matches"
                  description="Try a shorter name."
                  action={<Button variant="outline" size="sm" onClick={() => { setSearch(""); restart(); }}>Clear search</Button>}
                />
              )
            ) : null}

            {visible.map(({ section, model, isWildcard }, index) => {
              const startsGroup = index === 0 || visible[index - 1].section !== section;
              const chosen = added.has(model.value) || selectedModel === model.value;
              return (
                <div key={`${section.id}:${model.value}`} role="presentation">
                  {startsGroup ? (
                    <div role="presentation" className="sticky top-0 z-10 flex items-center gap-2 bg-popover px-5 pb-1.5 pt-3 text-[13px] font-semibold text-foreground sm:px-4">
                      {section.id === ROUTES ? null : <MemberIcon info={{ providerId: section.id, providerName: section.name }} size={16} />}
                      <span className="min-w-0 truncate">{section.name}</span>
                    </div>
                  ) : null}
                  <div
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={chosen}
                    data-active={index === active}
                    onMouseMove={() => index !== active && setCursor(index)}
                    // Keeps focus in the search box, so typing carries on after a click.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onPick(model)}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 px-5 py-1.5 sm:px-4",
                      index === active && "bg-accent",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center border",
                        multiple ? "rounded-xs" : "rounded-full",
                        chosen ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                    >
                      {chosen ? <Check className="size-3" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium leading-5 text-foreground">
                        {isWildcard ? "Every model from this provider" : model.isPlaceholder ? "Type a model ID yourself" : model.name}
                      </span>
                      {model.value !== model.name || isWildcard || model.isPlaceholder ? (
                        <span className="block break-all font-mono text-xs text-muted-foreground">{model.value}</span>
                      ) : null}
                    </span>
                    {model.isCustom ? <span className="shrink-0 text-xs text-muted-foreground">Custom</span> : null}
                    {section.id === ROUTES || isWildcard || model.isPlaceholder ? null : (
                      <CapacityBadges caps={getCaps(model.value)} size={12} className="shrink-0" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The model picker used across the app. With `closeOnSelect` it picks one model
 * and closes; without it, rows toggle and the caller keeps the list.
 */
export default function ModelSelectModal({
  isOpen,
  onClose,
  onSelect,
  onDeselect,
  onSelectBatch,
  onDeselectBatch,
  selectedModel,
  activeProviders = NO_VALUES,
  title = "Select model",
  size = "full",
  modelAliases = NO_ALIASES,
  kindFilter = null,
  capFilter = null,
  addedModelValues = NO_VALUES,
  closeOnSelect = true,
  allowProviderWildcard = false,
}) {
  const pick = (model) => {
    if (addedModelValues.includes(model.value) && onDeselect) onDeselect(model);
    else onSelect(model);
    if (closeOnSelect) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size={size}
      className="h-[min(90dvh,46rem)]"
      bodyClassName="flex flex-col overflow-hidden p-0 pt-0 pb-0 px-0"
      footerClassName="flex-row items-center justify-between sm:justify-between py-3"
      footer={
        closeOnSelect ? null : (
          <>
            <span className="text-sm text-muted-foreground" aria-live="polite">
              <span>{addedModelValues.length}</span> <span>selected</span>
            </span>
            <Button onClick={onClose}>Done</Button>
          </>
        )
      }
    >
      <PickerBody
        onPick={pick}
        onSelectMany={(models) => (onSelectBatch ? onSelectBatch(models) : models.forEach((model) => onSelect(model)))}
        onDeselectMany={(models) => {
          if (onDeselectBatch) onDeselectBatch(models);
          else if (onDeselect) models.forEach((model) => onDeselect(model));
        }}
        selectedModel={selectedModel}
        activeProviders={activeProviders}
        modelAliases={modelAliases}
        kindFilter={kindFilter}
        capFilter={capFilter}
        addedModelValues={addedModelValues}
        multiple={!closeOnSelect}
        allowProviderWildcard={allowProviderWildcard}
      />
    </Modal>
  );
}

ModelSelectModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  onDeselect: PropTypes.func,
  onSelectBatch: PropTypes.func,
  onDeselectBatch: PropTypes.func,
  selectedModel: PropTypes.string,
  activeProviders: PropTypes.arrayOf(PropTypes.shape({ provider: PropTypes.string.isRequired })),
  title: PropTypes.string,
  size: PropTypes.string,
  modelAliases: PropTypes.object,
  kindFilter: PropTypes.string,
  capFilter: PropTypes.string,
  addedModelValues: PropTypes.arrayOf(PropTypes.string),
  closeOnSelect: PropTypes.bool,
  allowProviderWildcard: PropTypes.bool,
};
