"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Plus } from "lucide-react";

import { ModelSelectModal } from "@/shared/components";
import MemberOrderEditor from "@/shared/components/MemberOrderEditor";
import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Switch } from "@/shared/components/ui/switch";
import { describeMember, memberHealth } from "@/shared/utils/memberHealth";

// pdf and videoInput exist in the settings, but no translator handles those blocks yet.
const INPUTS = [
  { key: "vision", title: "Images", description: "Used when a request has an image and the chosen model can't read images." },
  { key: "audioInput", title: "Audio", description: "Used when a request has audio and the chosen model can't listen to it." },
];

const DEFAULT_MODEL = "oc/mimo-v2.6-flash-free";
const upgradeModel = (model) => (model === "oc/mimo-v2.5-free" ? DEFAULT_MODEL : model);

/** Older installs saved a plain list of { model, enabled }. */
function readEntry(entry) {
  const models = Array.isArray(entry) ? entry.map((item) => item?.model || item) : entry?.models || [];
  return {
    enabled: Array.isArray(entry) || entry?.enabled !== false,
    roundRobin: !Array.isArray(entry) && Boolean(entry?.roundRobin),
    models: models.map(upgradeModel).filter(Boolean),
  };
}

const valueOf = (model) => model?.value || model?.name || model;

function InputPool({ input, entry, context, onChange }) {
  const [picking, setPicking] = useState(false);
  const { enabled, roundRobin, models } = entry;
  // The pool is never left empty: with no model of your own it falls back to the free one.
  const setModels = (next) => onChange({ ...entry, models: next.length > 0 ? next : [DEFAULT_MODEL] });
  const add = (items) => setModels([...new Set([...models, ...[items].flat().map(valueOf).filter(Boolean)])]);
  const remove = (items) => {
    const gone = new Set([items].flat().map(valueOf));
    setModels(models.filter((model) => !gone.has(model)));
  };

  return (
    <section className="border-t border-border py-6 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{input.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{input.description}</p>
        </div>
        <Switch checked={enabled} onCheckedChange={(next) => onChange({ ...entry, enabled: next })} aria-label={`Input fallback for ${input.title}`} />
      </div>

      {enabled ? (
        <div className="mt-4 flex flex-col gap-4">
          {models.length > 0 ? (
            <MemberOrderEditor
              members={models}
              onChange={setModels}
              onRemove={(index) => setModels(models.filter((_, position) => position !== index))}
              describe={(member) => describeMember(member, context)}
              getStatus={(member) => memberHealth(member, context)}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              <span>No model chosen. Requests go to the free default,</span>{" "}
              <code className="font-mono text-[13px]">{DEFAULT_MODEL}</code>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-h-9 items-center gap-3">
              <Switch id={`rotate-${input.key}`} checked={roundRobin} onCheckedChange={(next) => onChange({ ...entry, roundRobin: next })} />
              <Label htmlFor={`rotate-${input.key}`}>Take turns between models</Label>
            </div>
            <Button variant="outline" size="sm" onClick={() => setPicking(true)}><Plus /> Add models</Button>
          </div>
        </div>
      ) : null}

      {picking ? (
        <ModelSelectModal
          isOpen
          onClose={() => setPicking(false)}
          onSelect={add}
          onDeselect={remove}
          onSelectBatch={add}
          onDeselectBatch={remove}
          activeProviders={context.connections.filter((item) => item.isActive !== false)}
          title="Add models"
          addedModelValues={models}
          capFilter={input.key}
          closeOnSelect={false}
        />
      ) : null}
    </section>
  );
}

InputPool.propTypes = {
  input: PropTypes.object.isRequired,
  entry: PropTypes.object.isRequired,
  context: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
};

/** Models that take over when the chosen one can't read an image or audio. */
export default function InputFallbackPanel({ value, context, onChange }) {
  const entries = Object.fromEntries(INPUTS.map((input) => [input.key, readEntry(value?.[input.key])]));
  return (
    <div className="max-w-3xl">
      {INPUTS.map((input) => (
        <InputPool
          key={input.key}
          input={input}
          entry={entries[input.key]}
          context={context}
          onChange={(entry) => onChange({ ...value, ...entries, [input.key]: entry })}
        />
      ))}
    </div>
  );
}

InputFallbackPanel.propTypes = {
  value: PropTypes.object,
  context: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
};
