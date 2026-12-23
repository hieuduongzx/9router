"use client";

import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { Select } from "@/shared/components";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { EmptyKeysHint } from "./ToolLayout";
import { readKeyPresets, upsertKeyPreset, deleteKeyPreset, subscribeKeyPresets } from "./cliEndpointPresets";

const CUSTOM_VALUE = "__custom__";

const maskKey = (key = "") => (key.length > 12 ? `${key.slice(0, 6)}…${key.slice(-4)}` : "••••");

export default function ApiKeySelect({ value, onChange, apiKeys = [], id }) {
  const shellPath = useShellPath();
  const [savedKeys, setSavedKeys] = useState([]);
  // Custom mode is sticky once the user types, so an emptied input doesn't jump back to a dropdown option
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState("");

  useEffect(() => {
    const sync = () => setSavedKeys(readKeyPresets());
    sync();
    return subscribeKeyPresets(sync);
  }, []);

  const options = useMemo(
    () => [
      ...apiKeys.map((k) => ({ value: k.key, label: k.name ? `${k.name} (${maskKey(k.key)})` : maskKey(k.key) })),
      ...savedKeys.map((p) => ({ value: `saved:${p.name}`, label: `Saved key (${maskKey(p.key)})`, url: p.key, saved: true })),
      { value: CUSTOM_VALUE, label: "Another key…", url: "" },
    ],
    [apiKeys, savedKeys]
  );

  // Derive the active option from value — no sync effects needed when the parent updates it
  const matched = value ? options.find((o) => o.value === value || o.url === value) : null;
  const mode = matched ? matched.value : (customMode || value ? CUSTOM_VALUE : (options[0]?.value ?? CUSTOM_VALUE));
  const inputValue = customMode ? customInput : (value || "");
  const isSaved = typeof mode === "string" && mode.startsWith("saved:");
  const isCustom = mode === CUSTOM_VALUE;
  const canSave = isCustom && (value || "").trim().length > 0 && !apiKeys.some((k) => k.key === value);
  const noKeys = apiKeys.length === 0 && savedKeys.length === 0 && !customMode && !value;

  const handleSelect = (e) => {
    const next = e.target.value;
    if (next === CUSTOM_VALUE) {
      setCustomMode(true);
      setCustomInput("");
      onChange("");
      return;
    }
    setCustomMode(false);
    setCustomInput("");
    const opt = options.find((o) => o.value === next);
    if (opt) onChange(opt.url ?? opt.value);
  };

  const handleCustomInput = (e) => {
    const v = e.target.value;
    setCustomMode(true);
    setCustomInput(v);
    onChange(v);
  };

  const handleDeleteSaved = () => {
    if (!isSaved) return;
    deleteKeyPreset(mode.slice(6));
    setCustomMode(false);
    setCustomInput("");
    const fallback = options.find((o) => o.value !== CUSTOM_VALUE && o.value !== mode);
    onChange(fallback ? (fallback.url ?? fallback.value) : "");
  };

  if (noKeys) {
    return (
      <div className="grid gap-2">
        <EmptyKeysHint href={shellPath("/dashboard/api-keys")} />
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setCustomMode(true)}>
          Type a key instead
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-start gap-2">
        <Select
          id={id}
          value={mode}
          onChange={handleSelect}
          options={options}
          placeholder=""
          aria-label={id ? undefined : "API key"}
          className="min-w-0 flex-1"
        />
        {isSaved ? (
          <Button type="button" variant="outline" size="icon" onClick={handleDeleteSaved} aria-label="Delete saved key">
            <Trash2 aria-hidden />
          </Button>
        ) : null}
      </div>
      {isCustom ? (
        <div className="flex gap-2">
          <Input
            type="password"
            value={inputValue}
            onChange={handleCustomInput}
            placeholder="sk-…"
            aria-label="API key"
            autoComplete="off"
            className="font-mono text-[13px] md:text-[13px]"
          />
          <Button type="button" variant="outline" onClick={() => upsertKeyPreset((value || "").trim())} disabled={!canSave}>
            Save key
          </Button>
        </div>
      ) : null}
    </div>
  );
}
