"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X } from "lucide-react";

import { ConfirmModal, Input, Modal, Select } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Textarea } from "@/shared/components/ui/textarea";
import { notify } from "@/store/notificationStore";
import SaverRow from "./SaverRow";

const EMPTY_PRESET = { name: "", system: "", pairs: [] };
const FACTS = [
  { term: "What it changes", text: "The active preset goes in front of every request your keys make, before the original messages." },
  { term: "Risk", text: "It adds tokens to every request, and it is sent to AI providers. Do not put secrets in it." },
];

function freeName(name, presets) {
  const taken = new Set(presets.map((preset) => preset.name.toLowerCase()));
  let n = 2;
  while (taken.has(`${name} (${n})`.toLowerCase())) n += 1;
  return `${name} (${n})`;
}

/** `save(patch)` stores the patch on the account and throws with a readable message. */
export default function PromptPresets({ enabled, config, loading, save }) {
  const { active, presets } = config;
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selected = presets.find((preset) => preset.name === active);

  const persist = async (patch, message) => {
    setSaving(true);
    setError("");
    try {
      await save(patch);
      setDraft(null);
      if (message) notify.success(message);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const saveConfig = (name, list, message) =>
    persist({ customPromptConfig: { active: name, presets: list } }, message);

  const edit = (changes) => {
    setError("");
    setDraft((current) => ({ ...current, ...changes }));
  };
  const open = (preset, originalName) => {
    setError("");
    setDraft({ ...preset, originalName });
  };
  const close = () => {
    if (saving) return;
    setDraft(null);
    setError("");
  };
  const editPair = (index, changes) =>
    edit({ pairs: draft.pairs.map((pair, i) => (i === index ? { ...pair, ...changes } : pair)) });
  const movePair = (index, offset) => {
    const pairs = [...draft.pairs];
    [pairs[index], pairs[index + offset]] = [pairs[index + offset], pairs[index]];
    edit({ pairs });
  };

  const submit = (event) => {
    event.preventDefault();
    if (saving) return;
    const { originalName, system, pairs } = draft;
    const name = draft.name.trim();
    if (!name) return setError("Enter a preset name");
    if (presets.some((preset) => preset.name !== originalName && preset.name.toLowerCase() === name.toLowerCase())) {
      return setError("Preset names must be unique");
    }
    if (pairs.some((pair) => !pair.user.trim() || !pair.assistant.trim())) {
      return setError("Complete both messages in each pair");
    }
    const preset = { name, system, pairs };
    saveConfig(
      name,
      originalName ? presets.map((item) => (item.name === originalName ? preset : item)) : [...presets, preset],
      "Preset saved",
    );
  };

  const remove = async () => {
    const remaining = presets.filter((preset) => preset.name !== draft.originalName);
    await saveConfig(remaining[0]?.name || "", remaining, "Preset deleted");
    setConfirmDelete(false);
  };

  return (
    <SaverRow
      name="Prompt presets"
      summary="Adds your own instructions, and example exchanges if you want them, to every request."
      checked={enabled}
      onChange={(value) => persist({ customPromptEnabled: value })}
      disabled={saving}
      loading={loading}
      facts={FACTS}
    >
      {enabled ? (
        <div className="flex flex-wrap items-end gap-2">
          {selected ? (
            <>
              <div className="w-full sm:w-72">
                <label htmlFor="active-preset" className="mb-1.5 block text-[13px] font-semibold">Active preset</label>
                <Select
                  id="active-preset"
                  data-i18n-skip="true"
                  value={active}
                  options={presets.map((preset) => ({ value: preset.name, label: preset.name }))}
                  disabled={saving}
                  onChange={(event) => saveConfig(event.target.value, presets)}
                />
              </div>
              <Button type="button" variant="outline" onClick={() => open(selected, active)} disabled={saving}>Edit preset</Button>
            </>
          ) : (
            <p className="w-full text-[13px] text-muted-foreground">No presets yet. Nothing is added until you create one.</p>
          )}
          <Button type="button" variant="outline" onClick={() => open(EMPTY_PRESET, "")} disabled={saving}>
            <Plus aria-hidden />
            <span>New preset</span>
          </Button>
        </div>
      ) : null}
      {!draft && error ? (
        <Alert variant="destructive" className="mt-3"><AlertDescription>{error}</AlertDescription></Alert>
      ) : null}

      {draft ? (
        <Modal
          isOpen={!confirmDelete}
          size="2xl"
          title={draft.originalName ? "Edit preset" : "New preset"}
          description="The active preset is sent to AI providers. Do not include secrets."
          onClose={close}
          closeOnOverlay={false}
          footer={(
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              {error ? <p role="alert" className="w-full text-[13px] text-destructive">{error}</p> : null}
              {draft.originalName ? (
                <div className="mr-auto flex gap-1">
                  <Button type="button" variant="ghost" disabled={saving}
                    onClick={() => edit({ name: freeName(draft.originalName, presets), originalName: "" })}>
                    <Copy aria-hidden />
                    <span>Duplicate</span>
                  </Button>
                  <Button type="button" variant="ghost" disabled={saving} onClick={() => setConfirmDelete(true)}>
                    <Trash2 aria-hidden />
                    <span>Delete</span>
                  </Button>
                </div>
              ) : null}
              <Button type="button" variant="outline" onClick={close} disabled={saving}>Cancel</Button>
              <Button type="submit" form="prompt-preset-form" disabled={saving}>
                {draft.originalName ? "Save preset" : "Save and use"}
              </Button>
            </div>
          )}
        >
          <form id="prompt-preset-form" onSubmit={submit}>
            <fieldset className="min-w-0 space-y-5" disabled={saving}>
              <Input label="Preset name" value={draft.name} required onChange={(event) => edit({ name: event.target.value })} />
              <div>
                <label htmlFor="preset-system" className="mb-1.5 block text-sm font-semibold">Instructions (optional)</label>
                <Textarea
                  id="preset-system"
                  rows={4}
                  value={draft.system}
                  placeholder="Prefer editing existing files over creating new ones."
                  onChange={(event) => edit({ system: event.target.value })}
                />
              </div>
              <div>
                <p className="text-sm font-semibold">Example exchanges (optional)</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  The model reads these as earlier turns, so it copies their tone and format.
                </p>
                <ol className="mt-3 divide-y border-y empty:hidden">
                  {draft.pairs.map((pair, index) => (
                    <li key={index} className="py-4">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[13px] font-semibold"><span>Exchange</span> {index + 1}</p>
                        <div className="flex">
                          <Button type="button" variant="ghost" size="icon" aria-label="Move up" title="Move up"
                            disabled={index === 0} onClick={() => movePair(index, -1)}><ArrowUp aria-hidden /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label="Move down" title="Move down"
                            disabled={index === draft.pairs.length - 1} onClick={() => movePair(index, 1)}><ArrowDown aria-hidden /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label="Remove exchange" title="Remove exchange"
                            onClick={() => edit({ pairs: draft.pairs.filter((_, i) => i !== index) })}><X aria-hidden /></Button>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {[["user", "You say"], ["assistant", "It replies"]].map(([field, label]) => (
                          <label key={field} className="block text-[13px]">
                            <span className="mb-1 block text-muted-foreground">{label}</span>
                            <Textarea rows={3} value={pair[field]} required
                              onChange={(event) => editPair(index, { [field]: event.target.value })} />
                          </label>
                        ))}
                      </div>
                    </li>
                  ))}
                </ol>
                <Button type="button" variant="outline" className="mt-3"
                  onClick={() => edit({ pairs: [...draft.pairs, { user: "", assistant: "" }] })}>
                  <Plus aria-hidden />
                  <span>Add exchange</span>
                </Button>
              </div>
            </fieldset>
          </form>
        </Modal>
      ) : null}
      <ConfirmModal
        isOpen={confirmDelete}
        onClose={() => { if (!saving) setConfirmDelete(false); }}
        onConfirm={remove}
        title="Delete preset"
        message="This deletes the preset and its example exchanges. The first remaining preset becomes active."
        confirmText="Delete preset"
        variant="danger"
        loading={saving}
      />
    </SaverRow>
  );
}
