"use client";

import { useMemo, useSyncExternalStore } from "react";
import PropTypes from "prop-types";
import Toggle from "./Toggle";
import { Columns3 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";

export const REQUEST_TABLE_COLUMN_STORAGE_KEY = "9router.requestTable.columns";

export const HISTORY_COLUMNS = [
  { id: "time", label: "Time", defaultVisible: true, align: "left" },
  { id: "model", label: "Model", defaultVisible: true, align: "left" },
  { id: "apiKey", label: "Key", defaultVisible: true, align: "left" },
  { id: "status", label: "Outcome", defaultVisible: true, align: "left" },
  { id: "input", label: "Input", defaultVisible: true, align: "right" },
  { id: "cached", label: "Cached", defaultVisible: true, align: "right" },
  { id: "cacheWrite", label: "Cache write", defaultVisible: false, align: "right" },
  { id: "output", label: "Output", defaultVisible: true, align: "right" },
  { id: "timing", label: "Duration", defaultVisible: true, align: "right" },
  { id: "credits", label: "Cost", defaultVisible: true, align: "right" },
  { id: "mode", label: "Mode", defaultVisible: false, align: "left" },
  { id: "trace", label: "Request ID", defaultVisible: false, align: "left" },
];

export const ACTIVITY_COLUMNS = [
  { id: "time", label: "Time", defaultVisible: true, align: "left" },
  { id: "account", label: "Account", defaultVisible: true, align: "left" },
  { id: "apiKey", label: "API key", defaultVisible: false, align: "left" },
  { id: "model", label: "Model", defaultVisible: true, align: "left" },
  { id: "provider", label: "Provider", defaultVisible: true, align: "left" },
  { id: "status", label: "Outcome", defaultVisible: true, align: "left" },
  { id: "input", label: "Input", defaultVisible: true, align: "right" },
  { id: "cached", label: "Cached", defaultVisible: true, align: "right" },
  { id: "cacheWrite", label: "Cache write", defaultVisible: false, align: "right" },
  { id: "output", label: "Output", defaultVisible: true, align: "right" },
  { id: "timing", label: "Duration", defaultVisible: true, align: "right" },
  { id: "cost", label: "Cost", defaultVisible: true, align: "right" },
  { id: "mode", label: "Mode", defaultVisible: false, align: "left" },
];

const DEFAULT_COLUMNS = {
  history: Object.fromEntries(HISTORY_COLUMNS.map((column) => [column.id, column.defaultVisible])),
  activity: Object.fromEntries(ACTIVITY_COLUMNS.map((column) => [column.id, column.defaultVisible])),
};

const SERVER_SNAPSHOT = Object.freeze({
  history: Object.freeze({ ...DEFAULT_COLUMNS.history }),
  activity: Object.freeze({ ...DEFAULT_COLUMNS.activity }),
});

const listeners = new Set();
let cachedPrefs = null;

function cloneDefaults() {
  return {
    history: { ...DEFAULT_COLUMNS.history },
    activity: { ...DEFAULT_COLUMNS.activity },
  };
}

function normalizeTablePrefs(stored, table) {
  const defaults = DEFAULT_COLUMNS[table];
  const source = stored && typeof stored === "object" ? stored : {};
  const next = {};
  for (const id of Object.keys(defaults)) {
    next[id] = typeof source[id] === "boolean" ? source[id] : defaults[id];
  }
  return next;
}

function normalizePrefs(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    history: normalizeTablePrefs(source.history, "history"),
    activity: normalizeTablePrefs(source.activity, "activity"),
  };
}

function readStoredPrefs() {
  if (typeof window === "undefined") return cloneDefaults();
  try {
    const raw = window.localStorage.getItem(REQUEST_TABLE_COLUMN_STORAGE_KEY);
    return normalizePrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return cloneDefaults();
  }
}

function getSnapshot() {
  if (cachedPrefs === null) cachedPrefs = readStoredPrefs();
  return cachedPrefs;
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

function subscribe(onChange) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function writePrefs(next) {
  cachedPrefs = next;
  try {
    window.localStorage.setItem(REQUEST_TABLE_COLUMN_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* private mode / storage disabled — prefs still apply for this session */
  }
  listeners.forEach((onChange) => onChange());
}

export function useRequestTableColumns(table) {
  const prefs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const columns = table === "activity" ? ACTIVITY_COLUMNS : HISTORY_COLUMNS;
  const visibility = useMemo(
    () => normalizeTablePrefs(prefs[table], table),
    [prefs, table],
  );

  const setColumnVisible = (id, visible) => {
    const current = getSnapshot();
    writePrefs({
      ...current,
      [table]: {
        ...normalizeTablePrefs(current[table], table),
        [id]: Boolean(visible),
      },
    });
  };

  return { columns, visibility, setColumnVisible };
}

export default function RequestTableColumnSettings({ table, className }) {
  const { columns, visibility, setColumnVisible } = useRequestTableColumns(table);
  // The last visible column stays on, or the table has nothing to show.
  const visibleCount = columns.filter((column) => visibility[column.id] !== false).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={className}>
          <Columns3 aria-hidden />
          Columns
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-3">
        <p className="mb-1 px-1 text-[13px] font-semibold text-foreground">Columns to show</p>
        <ul className="flex flex-col">
          {columns.map((column) => {
            const checked = visibility[column.id] !== false;
            return (
              <li key={column.id}>
                <Toggle
                  size="sm"
                  className="w-full flex-row-reverse justify-between px-1 py-2"
                  checked={checked}
                  disabled={checked && visibleCount === 1}
                  onChange={(next) => setColumnVisible(column.id, next)}
                  label={column.label}
                />
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

RequestTableColumnSettings.propTypes = {
  table: PropTypes.oneOf(["history", "activity"]).isRequired,
  className: PropTypes.string,
};
