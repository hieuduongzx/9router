"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Switch } from "@/shared/components/ui/switch";
import { Button } from "@/shared/components/ui/button";
import { discountedPricing } from "@/shared/utils/discount";
import {
  PRICING_FIELDS,
  draftFromPricing,
  draftLooksFree,
  formatRate,
  formatRateSummary,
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

const listPricingOf = (route) => route?.listPricing || route?.pricing || {};

function parseDiscount(value) {
  const text = String(value ?? "").trim();
  const percent = text === "" ? 0 : Number(text);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error("Enter a discount from 0 to 100 percent.");
  return percent;
}

/** Form state for a route's rate, shared by the editor and the rate dialog. */
export function useRateDraft(route) {
  const [state, setState] = useState(() => ({
    // The list price. What a call is charged follows from it and the discount.
    draft: draftFromPricing(listPricingOf(route)),
    free: Boolean(route) && isFreePricing(listPricingOf(route)),
    discount: route?.discount ? String(route.discount) : "",
    // null: the rates were not touched. "set": new rates. "reset": back to the default.
    mode: null,
  }));

  const setField = (field, value) =>
    setState((current) => {
      const draft = { ...current.draft, [field]: value };
      // Typing a real rate leaves Free; zeroing everything enters it again.
      const free = Number(value) > 0 ? false : draftLooksFree(draft);
      return { ...current, draft, free, mode: "set" };
    });

  const setFree = (free) =>
    setState((current) => ({
      ...current,
      draft: draftFromPricing(free ? freePricing() : route?.defaultPricing || listPricingOf(route)),
      free,
      mode: "set",
    }));

  const setDiscount = (discount) => setState((current) => ({ ...current, discount }));

  const reset = () =>
    setState((current) => ({
      ...current,
      draft: draftFromPricing(route?.defaultPricing || {}),
      free: Boolean(route?.defaultPricing) && isFreePricing(route.defaultPricing),
      mode: "reset",
    }));

  /**
   * What to store: rates of its own, a discount, or both. Null when the route uses the
   * default rates at full price. Throws when a rate or the discount is out of range.
   */
  const entry = () => {
    const own = state.mode === "set" || (state.mode === null && route?.pricingSource === "custom");
    const discount = own && state.free ? 0 : parseDiscount(state.discount);
    if (!own && !discount) return null;
    return {
      ...(own ? parseDraft(state.draft, { basePricing: listPricingOf(route), free: state.free }) : {}),
      ...(discount ? { discount } : {}),
    };
  };

  /** The write that saves this form, or null when nothing changed. */
  const change = () => {
    const next = entry();
    if (state.mode === null && (next?.discount || 0) === (route?.discount || 0)) return null;
    return next ? { mode: "set", pricing: next } : { mode: "reset" };
  };

  return {
    ...state,
    setField,
    setFree,
    setDiscount,
    reset,
    entry,
    change,
    standard: route?.defaultPricing || null,
    standardSource: route?.defaultSource || null,
    usesStandard: state.mode === "reset" || (state.mode === null && route?.pricingSource === "default"),
  };
}

/** The price left of a list rate, or null while either number is missing or out of range. */
function afterDiscount(value, discount) {
  const percent = Number(discount);
  const rate = String(value ?? "").trim() === "" ? NaN : Number(value);
  if (!(percent > 0 && percent <= 100) || !(rate > 0)) return null;
  return discountedPricing({ rate }, percent).rate;
}

/** Where the standard rate comes from, so nobody has to guess what the button puts back. */
function StandardSource({ source }) {
  if (!source) return null;
  const listed = source.from === "models.dev";
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      <span>{listed ? "From the models.dev price list, checked once a day." : "From the price table built into this app."}</span>
      {listed && source.syncedAt ? <> <span>Last updated</span> <span className="tabular-nums">{new Date(source.syncedAt).toLocaleString()}</span>.</> : null}
      {source.model ? <> <span>Rate of the first member,</span> <code className="break-words font-mono text-foreground">{source.model}</code></> : null}
    </p>
  );
}

StandardSource.propTypes = { source: PropTypes.shape({ from: PropTypes.string, syncedAt: PropTypes.number, model: PropTypes.string }) };

export default function RateFields({ rate, routeName, billingKey, disabled = false }) {
  const fields = PRICING_FIELDS.map(([field]) => ({ field, reduced: rate.free ? null : afterDiscount(rate.draft[field], rate.discount) }));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Label htmlFor="route-free">Free</Label>
          <p className="mt-1 text-sm text-muted-foreground">Requests to this route cost nothing.</p>
        </div>
        <Switch
          id="route-free"
          checked={rate.free}
          disabled={disabled}
          onCheckedChange={rate.setFree}
          aria-label={`Make ${routeName || "this route"} free`}
        />
      </div>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Label htmlFor="route-discount">Discount</Label>
          <p id="route-discount-hint" className="mt-1 text-sm text-muted-foreground">Taken off every rate below. Leave empty for full price.</p>
        </div>
        <div className="relative w-28 shrink-0">
          <Input
            id="route-discount"
            type="number"
            min="0"
            max="100"
            step="any"
            inputMode="decimal"
            placeholder="0"
            aria-describedby="route-discount-hint"
            disabled={disabled || rate.free}
            value={rate.free ? "" : rate.discount}
            onChange={(event) => rate.setDiscount(event.target.value)}
            className="pr-8 tabular-nums"
          />
          <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
        {fields.map(({ field, reduced }) => (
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
            {reduced === null ? null : (
              <p className="text-sm text-muted-foreground">
                <span>After discount</span> <span className="font-medium tabular-nums text-foreground">{formatRate(reduced)}</span>
              </p>
            )}
          </div>
        ))}
      </div>

      {rate.standard ? (
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-t border-border pt-4">
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-sm">
              <span className="font-medium">Standard rate</span>{" "}
              <span className="tabular-nums">{formatRateSummary(rate.standard)}</span>
            </p>
            <StandardSource source={rate.standardSource} />
            {rate.mode === "reset" ? <p className="mt-1 text-sm font-medium">The standard rate applies when you save.</p> : null}
          </div>
          <Button type="button" variant="outline" size="sm" disabled={disabled || rate.usesStandard} onClick={rate.reset}>
            {rate.usesStandard ? "Using standard rate" : "Use standard rate"}
          </Button>
        </div>
      ) : null}

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        <span>Rates are US dollars per million tokens. Billed as</span>{" "}
        <code className="break-all font-mono text-foreground">{billingKey}</code>
      </p>
    </div>
  );
}

RateFields.propTypes = {
  rate: PropTypes.object.isRequired,
  routeName: PropTypes.string,
  billingKey: PropTypes.string,
  disabled: PropTypes.bool,
};
