"use client";

import PropTypes from "prop-types";

import { Select } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Icon } from "@/shared/components/ui/icon";
import { Switch } from "@/shared/components/ui/switch";
import {
  MODEL_CAPABILITIES,
  deriveComboCapabilities,
  getComboThinkingProfile,
  thinkingModeMeta,
} from "@/shared/utils/comboModelConfig";

/** The thinking levels these members support, plus the saved one if a member change dropped it. */
export function thinkingOptionsFor(routedModels, current) {
  const { options } = getComboThinkingProfile(routedModels);
  const saved = thinkingModeMeta(current);
  return options.some((option) => option.value === saved.value) ? options : [...options, saved];
}

export default function BehaviourFields({ routedModels, thinkingMode, onThinkingChange, overrides, onOverridesChange, disabled = false }) {
  const profile = getComboThinkingProfile(routedModels);
  const inherited = deriveComboCapabilities(routedModels);
  const overrideCount = Object.keys(overrides).length;

  const setCapability = (key, enabled) => {
    const next = { ...overrides };
    // Matching what the members give is not an override.
    if (Boolean(inherited[key]) === enabled) delete next[key];
    else next[key] = enabled;
    onOverridesChange(next);
  };

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Select
          label="Default thinking"
          value={thinkingModeMeta(thinkingMode).value}
          onChange={(event) => onThinkingChange(event.target.value)}
          options={thinkingOptionsFor(routedModels, thinkingMode)}
          disabled={disabled}
          className="sm:max-w-sm"
        />
        <p className="text-[13px] text-muted-foreground">
          <span>{thinkingModeMeta(thinkingMode).description}</span> <span>A level set by the client always wins.</span>
        </p>
        {thinkingMode === "none" && profile.cannotDisable > 0 ? (
          <Alert variant="warning">
            <AlertDescription>
              {profile.cannotDisable === 1
                ? "One member can't turn thinking off. It uses its lowest level instead."
                : `${profile.cannotDisable} members can't turn thinking off. They use their lowest level instead.`}
            </AlertDescription>
          </Alert>
        ) : null}
      </section>

      <section>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">Capabilities</h3>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Shown on the Models page and in <code className="font-mono">/v1/models</code>. They come from the members unless you change them.
            </p>
          </div>
          {overrideCount > 0 ? (
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onOverridesChange({})}>
              Reset to members
            </Button>
          ) : null}
        </div>
        <ul className="mt-3 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          {MODEL_CAPABILITIES.map(([key, label, icon]) => {
            const overridden = Object.hasOwn(overrides, key);
            const enabled = overridden ? overrides[key] : Boolean(inherited[key]);
            return (
              <li key={key} className="flex min-h-12 items-center gap-3 border-b border-border py-2">
                <Icon name={icon} aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <label htmlFor={`capability-${key}`} className="min-w-0 flex-1 cursor-pointer text-sm">
                  <span className="block font-medium">{label}</span>
                  {overridden ? <span className="block text-[13px] text-muted-foreground">Changed by you</span> : null}
                </label>
                <Switch id={`capability-${key}`} checked={enabled} disabled={disabled} onCheckedChange={(next) => setCapability(key, next)} />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

BehaviourFields.propTypes = {
  routedModels: PropTypes.arrayOf(PropTypes.string).isRequired,
  thinkingMode: PropTypes.string.isRequired,
  onThinkingChange: PropTypes.func.isRequired,
  overrides: PropTypes.object.isRequired,
  onOverridesChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};
