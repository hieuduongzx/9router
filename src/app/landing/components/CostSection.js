"use client";

import { useMemo, useState } from "react";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { monthlyCost } from "@/shared/utils/workloadCost";
import Section, { SectionHeading } from "./Section";

const ROWS = 7;
const COUNT = new Intl.NumberFormat("en-US");
const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

/** Starting points, not measurements: every number can be moved. */
const PRESETS = [
  { value: "code", label: "Coding agent", calls: 200, input: 40000, output: 1200, cached: 70 },
  { value: "chat", label: "Chat app", calls: 500, input: 4000, output: 800, cached: 0 },
  { value: "batch", label: "Batch job", calls: 1000, input: 20000, output: 2000, cached: 0 },
];

const FIELDS = [
  { key: "calls", label: "Calls a day", steps: [10, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000] },
  { key: "input", label: "Input tokens per call", steps: [200, 500, 800, 1500, 4000, 10000, 20000, 40000, 80000, 150000] },
  { key: "output", label: "Output tokens per call", steps: [50, 100, 150, 400, 800, 1200, 2000, 4000, 8000, 16000] },
  { key: "cached", label: "Input read from cache", steps: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90], percent: true },
];

function Slider({ field, value, onChange }) {
  const index = Math.max(0, field.steps.indexOf(value));
  const text = field.percent ? `${value}%` : COUNT.format(value);
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{field.label}</span>
        <span className="font-mono tabular-nums">{text}</span>
      </span>
      <input
        type="range"
        min={0}
        max={field.steps.length - 1}
        step={1}
        value={index}
        onChange={(event) => onChange(field.steps[Number(event.target.value)])}
        aria-valuetext={text}
        className="range mt-2.5"
        style={{ "--fill": `${(index / (field.steps.length - 1)) * 100}%` }}
      />
    </label>
  );
}
Slider.propTypes = { field: PropTypes.object.isRequired, value: PropTypes.number.isRequired, onChange: PropTypes.func.isRequired };

/** The price list, turned into a monthly bill for the reader's own traffic. */
export default function CostSection({ models }) {
  const [preset, setPreset] = useState("code");
  const [load, setLoad] = useState(PRESETS[0]);
  const [all, setAll] = useState(false);

  const rows = useMemo(
    () => models
      .map((model) => ({
        model,
        cost: monthlyCost({ pricing: model.pricing, callsPerDay: load.calls, inputTokens: load.input, outputTokens: load.output, cachedShare: load.cached / 100 }),
      }))
      .filter((row) => row.cost !== null)
      .sort((a, b) => a.cost - b.cost),
    [models, load],
  );
  const top = Math.max(...rows.map((row) => row.cost), 0.01);
  const shown = all ? rows : rows.slice(0, ROWS);

  return (
    <Section id="cost" labelledBy="cost-title">
      <SectionHeading id="cost-title" title="What would yours cost?">
        Set your traffic. This is the bill for 30 days at the prices above, with each call rounded up to a whole cent.
      </SectionHeading>
      <div className="mt-10 grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14">
        <div className="grid content-start gap-7">
          <SegmentedControl
            ariaLabel="Example traffic"
            className="flex w-full [&>button]:flex-1 [&>button]:whitespace-nowrap [&>button]:px-1.5"
            value={preset}
            onChange={(value) => {
              setPreset(value);
              setLoad(PRESETS.find((entry) => entry.value === value));
            }}
            options={PRESETS}
          />
          {FIELDS.map((field) => (
            <Slider
              key={field.key}
              field={field}
              value={load[field.key]}
              onChange={(value) => {
                setPreset("");
                setLoad((current) => ({ ...current, [field.key]: value }));
              }}
            />
          ))}
        </div>
        <div className="min-w-0">
          {rows.length ? (
            <ol className="grid gap-1.5">
              {shown.map(({ model, cost }) => (
                <li key={model.id} className="relative overflow-hidden rounded-md bg-card">
                  <span aria-hidden className="absolute inset-y-0 left-0 bg-white/12 transition-[width] duration-300 ease-snappy" style={{ width: `${Math.max(0.5, (cost / top) * 100)}%` }} />
                  <span className="relative flex h-10 items-center gap-2.5 px-3.5 text-sm">
                    <LobeProviderIcon iconKey={model.providerIcon} name={model.provider} className="size-5" />
                    <span className="min-w-0 flex-1 truncate font-medium" data-i18n-skip="true">{model.id}</span>
                    <span className="shrink-0 font-mono tabular-nums">{MONEY.format(cost)}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : <EmptyState compact title="No priced models yet" description="The estimate needs at least one published price." />}
          {rows.length > shown.length ? (
            <Button variant="outline" className="mt-4 w-full" onClick={() => setAll(true)}>{`Show ${rows.length - shown.length} more`}</Button>
          ) : null}
        </div>
      </div>
    </Section>
  );
}
CostSection.propTypes = { models: PropTypes.array.isRequired };
