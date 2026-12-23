"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Switch } from "@/shared/components/ui/switch";
import { Button } from "@/shared/components/ui/button";
import {
  PRICING_FIELDS,
  draftFromPricing,
  draftLooksFree,
  freePricing,
  isFreePricing,
  parseDraft,
} from "@/shared/utils/modelPricing";

const FIELD_LABELS = {
  input: "Input",
  output: "Output",
  cached: "Cached input",
  reasoning: "Reasoning",
  cache_creation: "Cache write",
};

/** Form state for a route's rate, shared by the editor and the rate dialog. */
export function useRateDraft(route) {
  const [state, setState] = useState(() => ({
    draft: draftFromPricing(route?.pricing || {}),
    free: Boolean(route) && isFreePricing(route.pricing),
    // null: nothing to write. "set": a new rate. "reset": back to the default.
    mode: null,
  }));

  const setField = (field, value) =>
    setState((current) => {
      const draft = { ...current.draft, [field]: value };
      // Typing a real rate leaves Free; zeroing everything enters it again.
      const free = Number(value) > 0 ? false : draftLooksFree(draft);
      return { draft, free, mode: "set" };
    });

  const setFree = (free) =>
    setState({
      draft: draftFromPricing(free ? freePricing() : route?.defaultPricing || route?.pricing || {}),
      free,
      mode: "set",
    });

  const reset = () =>
    setState({
      draft: draftFromPricing(route?.defaultPricing || {}),
      free: Boolean(route?.defaultPricing) && isFreePricing(route.defaultPricing),
      mode: "reset",
    });

  /** Throws when a rate is not a number of zero or more. */
  const pricing = () => parseDraft(state.draft, { basePricing: route?.pricing || {}, free: state.free });

  return { ...state, setField, setFree, reset, pricing, canReset: route?.pricingSource === "custom" && state.mode !== "reset" };
}

export default function RateFields({ rate, routeName, billingKey, disabled = false }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Label htmlFor="route-free">Free</Label>
          <p className="mt-1 text-[13px] text-muted-foreground">Requests to this route cost nothing.</p>
        </div>
        <Switch
          id="route-free"
          checked={rate.free}
          disabled={disabled}
          onCheckedChange={rate.setFree}
          aria-label={`Make ${routeName || "this route"} free`}
        />
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
        {PRICING_FIELDS.map(([field]) => (
          <div key={field} className="flex flex-col gap-2">
            <Label htmlFor={`rate-${field}`}>{FIELD_LABELS[field]}</Label>
            <div className="relative">
              <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
              <Input
                id={`rate-${field}`}
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                placeholder="0"
                disabled={disabled || rate.free}
                value={rate.draft[field] ?? ""}
                onChange={(event) => rate.setField(field, event.target.value)}
                className="pl-6 tabular-nums"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-4 text-[13px] text-muted-foreground">
        <p className="min-w-0">
          <span>Rates are US dollars per million tokens. Billed as</span>{" "}
          <code className="break-all font-mono text-foreground">{billingKey}</code>
        </p>
        {rate.mode === "reset" ? <p className="font-semibold text-foreground">The default rate returns when you save.</p> : null}
        {rate.canReset ? (
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={rate.reset}>
            Restore default rate
          </Button>
        ) : null}
      </div>
    </div>
  );
}

RateFields.propTypes = {
  rate: PropTypes.object.isRequired,
  routeName: PropTypes.string,
  billingKey: PropTypes.string,
  disabled: PropTypes.bool,
};
