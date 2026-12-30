"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";
import { CHART_OTHER, CHART_RAMP } from "@/shared/utils/chartTheme";
import { providerLabel } from "@/shared/utils/providerLabel";
import { buildTrafficFlow, flowLayout } from "@/shared/utils/trafficFlow";

const METRICS = [
  { value: "requests", label: "Requests" },
  { value: "tokens", label: "Tokens" },
  { value: "cost", label: "Spend" },
  { value: "images", label: "Images" },
];
const count = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const format = (value, metric) => metric === "cost" ? money.format(value) : value >= 100000 ? compact.format(value) : count.format(value);

export function requestListUrl(system, period, filters) {
  const params = new URLSearchParams({ tab: system ? "requests" : "details", period, ...filters });
  return `${system ? "/admin/activity" : "/dashboard/usage"}?${params}`;
}

function FlowDiagram({ flow, metric, system, period }) {
  const [selected, setSelected] = useState(null);
  const { links, height } = useMemo(() => flowLayout(flow, 58), [flow]);
  const current = selected && flow[selected.side]?.find((node) => node.id === selected.id);
  const position = current ? flow[selected.side].indexOf(current) : -1;
  const sourceColor = (index) => typeof flow.left[index].id === "string" ? CHART_RAMP[index] : CHART_OTHER;
  // A key or provider can serve chat too. Only offer the image drill-down
  // once a model is selected so the request list matches the shown count.
  const filters = metric === "images"
    ? current?.filter?.model && { model: current.filter.model, status: "success" }
    : current ? current.filter : {};
  const label = (node, side) => side === "left" && system && typeof node.id === "string" ? providerLabel(node.label) : node.label;

  const column = (side) => (
    <div className="grid min-w-0 items-center" style={{ gridTemplateRows: `repeat(${flow[side].length}, minmax(0, 1fr))` }}>
      {flow[side].map((node, index) => {
        const pressed = node === current;
        const value = !current || selected.side === side ? node.value
          : side === "left" ? flow.matrix[index][position] : flow.matrix[position][index];
        const name = label(node, side);
        return (
          <button key={index} type="button" aria-pressed={pressed} title={`${name} · ${format(value, metric)}`}
            onClick={() => setSelected(pressed ? null : { side, id: node.id })}
            className={cn("relative flex min-h-12 min-w-0 flex-col justify-center gap-0.5 rounded-sm px-1.5 py-1 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring @min-[31rem]:px-3",
              side === "left" && "text-right", pressed && "bg-secondary")}>
            <span aria-hidden className={cn("absolute top-1 bottom-1 w-[3px] rounded-sm", side === "left" ? "right-0" : "left-0")}
              style={{ backgroundColor: !value ? "var(--input)" : side === "left" ? sourceColor(index) : CHART_OTHER }} />
            <span data-i18n-skip={typeof node.id === "string" ? "true" : undefined}
              className="line-clamp-2 w-full text-xs leading-4 font-medium [overflow-wrap:anywhere] @min-[31rem]:text-sm @min-[31rem]:leading-4">{name}</span>
            <span className="block w-full truncate text-xs tabular-nums text-muted-foreground">{format(value, metric)}</span>
          </button>
        );
      })}
    </div>
  );
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_18%_minmax(0,1fr)] @min-[31rem]:grid-cols-[minmax(0,1fr)_32%_minmax(0,1fr)]">
        <span className="pr-3 text-right text-xs text-muted-foreground">{system ? "Providers" : "API keys"}</span>
        <ArrowRight className="mx-auto size-3.5 text-muted-foreground" aria-hidden />
        <span className="pl-3 text-xs text-muted-foreground">Models</span>
        {column("left")}
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden>
          {links.map(({ source, target, width, start, end }) => {
            const active = current && (selected.side === "left" ? source : target) === position;
            return (
              <path key={`${source}-${target}`} d={`M0,${start} C48,${start} 52,${end} 100,${end}`}
                fill="none" stroke={sourceColor(source)}
                strokeOpacity={active ? 1 : current ? 0.12 : 0.76} strokeWidth={Math.max(1.4, width)}
                className="transition-[stroke,stroke-opacity] motion-reduce:transition-none" />
            );
          })}
        </svg>
        {column("right")}
      </div>
      <div className="mt-2 flex min-h-10 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2 text-xs text-muted-foreground">
        <div className={cn("flex min-w-0 flex-1 items-center gap-2", current ? "basis-60" : "basis-40")} role="status">
          {current ? (
            <>
              <Button variant="ghost" size="icon-sm" onClick={() => setSelected(null)} aria-label="Clear selection"><X /></Button>
              <span className="min-w-0 [overflow-wrap:anywhere]" data-i18n-skip={typeof current.id === "string" ? "true" : undefined}>{label(current, selected.side)}</span>
              <span className="shrink-0 font-medium text-foreground">{format(current.value, metric)} · {Number((100 * current.value / flow.total).toFixed(1))}%</span>
            </>
          ) : <span>{metric === "images" ? "Select a model to see its successful image requests." : "Select a name to trace its requests."}</span>}
        </div>
        {filters ? (
          <Link className="ml-auto inline-flex min-h-9 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline" href={requestListUrl(system, period, filters)}>
            <span>View requests</span><ArrowRight aria-hidden className="size-3.5" />
          </Link>
        ) : null}
      </div>
    </>
  );
}

export default function TrafficFlow({ stats, system = false, period, periodLabel }) {
  const [metric, setMetric] = useState("requests");
  const flow = useMemo(() => buildTrafficFlow(stats, system, metric), [stats, system, metric]);
  return (
    <section aria-labelledby="request-flow" className="@container min-w-0 rounded-lg border bg-card px-3 pt-4 pb-2 sm:px-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" id="request-flow">{system ? "Provider traffic" : "Traffic by API key"}</h2>
          <p className="text-xs text-muted-foreground">{periodLabel}</p>
        </div>
        <SegmentedControl options={METRICS} size="lg" value={metric} onChange={setMetric} ariaLabel="Flow metric"
          className="max-[390px]:[&>button]:px-2 max-[390px]:[&>button]:text-xs" />
      </div>
      {flow.total > 0 ? <FlowDiagram key={`${period}-${metric}`} flow={flow} metric={metric} system={system} period={period} /> : (
        <div className="grid min-h-28 place-items-center text-sm text-muted-foreground">
          {metric === "images" ? "No successful image requests in this period"
            : metric === "cost" ? "No spend in this period" : metric === "tokens" ? "No tokens in this period" : "No requests in this period"}
        </div>
      )}
    </section>
  );
}
