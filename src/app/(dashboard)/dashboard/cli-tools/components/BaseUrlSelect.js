"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Select } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { UPDATER_CONFIG } from "@/shared/constants/config";
import { readPresets, upsertPreset, deletePreset, subscribePresets, stripSlash } from "./cliEndpointPresets";

const CUSTOM_VALUE = "__custom__";

const ensureV1 = (url) => {
  const trimmed = (url || "").replace(/\/+$/, "");
  if (!trimmed) return "";
  return /\/v1$/.test(trimmed) ? trimmed : `${trimmed}/v1`;
};

const buildOptions = ({ requiresExternalUrl, cloudEnabled, cloudUrl, savedPresets, withV1 }) => {
  const opts = [];
  const wrap = (url) => (withV1 ? ensureV1(url) : (url || "").replace(/\/+$/, ""));
  if (!requiresExternalUrl) {
    const localUrl = wrap(`http://127.0.0.1:${UPDATER_CONFIG.appPort}`);
    opts.push({ value: "local", label: localUrl, url: localUrl });
  }
  if (cloudEnabled && cloudUrl) {
    const u = wrap(cloudUrl);
    opts.push({ value: "cloud", label: u, url: u });
  }
  savedPresets.forEach((p) => {
    opts.push({ value: `saved:${p.name}`, label: p.baseUrl, url: p.baseUrl, saved: true });
  });
  opts.push({ value: CUSTOM_VALUE, label: "Another address…", url: "" });
  return opts;
};

export default function BaseUrlSelect({
  value,
  onChange,
  requiresExternalUrl = false,
  cloudEnabled = false,
  cloudUrl = "",
  withV1 = true,
  currentUrl = "",
  id,
}) {
  const [savedPresets, setSavedPresets] = useState([]);
  const [presetsLoaded, setPresetsLoaded] = useState(false);
  const [mode, setMode] = useState("");
  const [customInput, setCustomInput] = useState("");
  const initializedRef = useRef(false);
  const currentUrlRef = useRef("");
  const customInputRef = useRef("");

  useEffect(() => {
    const sync = () => {
      const presets = readPresets();
      setSavedPresets(presets);
      // A preset saved elsewhere (e.g. on Apply) takes over the custom slot
      setMode((prev) => {
        if (prev !== CUSTOM_VALUE) return prev;
        const typed = stripSlash(customInputRef.current);
        if (!typed) return prev;
        const match = presets.find((p) => {
          const saved = stripSlash(p.baseUrl);
          return saved === typed || saved === ensureV1(typed);
        });
        return match ? `saved:${match.name}` : prev;
      });
    };
    sync();
    setPresetsLoaded(true);
    return subscribePresets(sync);
  }, []);

  const options = useMemo(
    () => buildOptions({ requiresExternalUrl, cloudEnabled, cloudUrl, savedPresets, withV1 }),
    [requiresExternalUrl, cloudEnabled, cloudUrl, savedPresets, withV1]
  );

  // Sync the active config URL without replacing edits unless the config itself changes.
  useEffect(() => {
    if (!presetsLoaded || options.length === 0) return;
    const normalizeUrl = (url) => (withV1 ? ensureV1(url) : stripSlash(url));
    const current = normalizeUrl(currentUrl);
    if (initializedRef.current && currentUrlRef.current === current) return;
    initializedRef.current = true;
    currentUrlRef.current = current;
    const matched = current
      ? options.find((o) => o.value !== CUSTOM_VALUE && normalizeUrl(o.url) === current)
      : null;
    if (matched) {
      setCustomInput("");
      customInputRef.current = "";
      setMode(matched.value);
      onChange(matched.url);
    } else if (current) {
      setCustomInput(current);
      customInputRef.current = current;
      setMode(CUSTOM_VALUE);
      onChange(current);
    } else {
      const target = options.find((o) => o.value !== CUSTOM_VALUE);
      if (!target) return;
      setMode(target.value);
      onChange(target.url);
    }
  }, [presetsLoaded, options, onChange, currentUrl, withV1]);

  const handleSelect = (e) => {
    const next = e.target.value;
    setMode(next);
    if (next === CUSTOM_VALUE) {
      setCustomInput("");
      onChange("");
      return;
    }
    const opt = options.find((o) => o.value === next);
    if (opt) onChange(opt.url);
  };

  const handleCustomInput = (e) => {
    const v = e.target.value;
    customInputRef.current = v;
    setCustomInput(v);
    onChange(v);
  };

  const handleSave = () => {
    const trimmed = (value || "").trim();
    if (!trimmed) return;
    let name = trimmed;
    try { name = new URL(trimmed).host; } catch {}
    // Two addresses on one host must not overwrite each other.
    if (savedPresets.some((p) => p.name === name && stripSlash(p.baseUrl) !== stripSlash(trimmed))) name = trimmed;
    const saved = upsertPreset(trimmed, name);
    if (saved) setMode(`saved:${saved}`);
  };

  const handleDeleteSaved = () => {
    if (!mode.startsWith("saved:")) return;
    deletePreset(mode.slice(6));
    setCustomInput("");
    const fallback = options.find((o) => o.value !== CUSTOM_VALUE && o.value !== mode);
    if (fallback) {
      setMode(fallback.value);
      onChange(fallback.url);
    } else {
      setMode(CUSTOM_VALUE);
      onChange("");
    }
  };

  const isSaved = mode.startsWith("saved:");
  const isCustom = mode === CUSTOM_VALUE;
  const canSave = isCustom && (customInput || "").trim().length > 0;

  return (
    <div className="grid gap-2">
      <div className="flex items-start gap-2">
        <Select
          id={id}
          value={mode}
          onChange={handleSelect}
          options={options}
          placeholder=""
          aria-label={id ? undefined : "Endpoint"}
          className="min-w-0 flex-1"
        />
        {isSaved ? (
          <Button type="button" variant="outline" size="icon" onClick={handleDeleteSaved} aria-label="Delete saved address">
            <Trash2 aria-hidden />
          </Button>
        ) : null}
      </div>
      {isCustom ? (
        <div className="flex gap-2">
          <Input
            type="url"
            value={customInput}
            onChange={handleCustomInput}
            placeholder={withV1 ? "https://example.com/v1" : "https://example.com"}
            aria-label="Endpoint address"
            spellCheck={false}
            className="font-mono text-[13px] md:text-[13px]"
          />
          <Button type="button" variant="outline" onClick={handleSave} disabled={!canSave}>Save address</Button>
        </div>
      ) : null}
    </div>
  );
}
