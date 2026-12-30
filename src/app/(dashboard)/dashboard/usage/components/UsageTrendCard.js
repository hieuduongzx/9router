"use client";

import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartTooltip from "@/shared/components/ChartTooltip";
import EmptyState from "@/shared/components/EmptyState";
import SegmentedControl from "@/shared/components/SegmentedControl";
import Toggle from "@/shared/components/Toggle";
import { Card } from "@/shared/components/ui/card";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { CHART_COLORS, CHART_CURSOR, CHART_GRID, CHART_OTHER, CHART_RAMP, CHART_TICK, chartFill } from "@/shared/utils/chartTheme";
import { formatCompact, formatCount, formatMoney } from "@/shared/components/usageFormat";
import { cn } from "@/shared/utils/cn";
import { foldSeries } from "./usageReport";

const METRICS = [
  { value: "cost", label: "Cost" },
  { value: "requests", label: "Requests" },
  { value: "tokens", label: "Tokens" },
];
const METRIC_FIELD = {
  cost: { prefix: "c_", total: "cost", name: "Cost" },
  requests: { prefix: "r_", total: "requests", name: "Requests" },
  tokens: { prefix: "t_", total: "tokens", name: "Tokens" },
};
/** Past this many bars a gap between segments would be wider than the segment. */
const MAX_GAPPED_BARS = 45;

function formatValue(metric, value) {
  if (metric === "cost") return formatMoney(value);
  return metric === "requests" ? formatCount(value) : formatCompact(value);
}

/** Cents only while the axis is short enough for them to tell ticks apart. */
function axisTick(metric, max) {
  return (value) => {
    if (metric !== "cost") return formatCompact(value);
    if (max >= 20 || !value) return `$${formatCompact(value)}`;
    return `$${Number(value).toFixed(2)}`;
  };
}

function Legend({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 px-5 pt-4 sm:px-6" aria-label="Chart legend">
      {items.map((item) => (
        <li key={item.dataKey} className="flex min-w-0 items-center gap-2 text-sm text-foreground">
          <span aria-hidden className="size-2.5 shrink-0 rounded-[2px] border" style={{ backgroundColor: chartFill(item.color), borderColor: item.color }} />
          <span className="max-w-48 truncate" title={item.name}>{item.name}</span>
        </li>
      ))}
    </ul>
  );
}

Legend.propTypes = { items: PropTypes.array.isRequired };

/**
 * Use the metric's colour for a single series. Split views use a labelled
 * colour for each named model and a neutral remainder.
 */
export default function UsageTrendCard({ points, series, ranking, model = "", loading = false, fetching = false, emptyAction }) {
  const [metric, setMetric] = useState("cost");
  const [split, setSplit] = useState(false);
  const field = METRIC_FIELD[metric];
  const modelMissing = Boolean(model) && points.length > 0 && !series.some((item) => item.id === model);

  const chart = useMemo(() => {
    const color = CHART_COLORS[metric];
    if (model) return { points, items: [{ dataKey: `${field.prefix}${model}`, name: model, color }] };
    if (!split) return { points, items: [{ dataKey: field.total, name: field.name, color }] };
    const folded = foldSeries(points, series, ranking);
    return {
      points: folded.points,
      items: folded.series.map((item, index) => ({
        dataKey: `${field.prefix}${item.id}`,
        name: item.name,
        color: item.id === "other" ? CHART_OTHER : CHART_RAMP[index],
      })),
    };
  }, [points, series, ranking, model, split, field, metric]);

  const hasData = points.some((point) => (Number(point.requests) || 0) > 0);
  const stacked = chart.items.length > 1;
  const max = points.reduce((largest, point) => Math.max(largest, Number(point[model ? chart.items[0].dataKey : field.total]) || 0), 0);
  const gap = stacked && points.length <= MAX_GAPPED_BARS ? 1.5 : 0;

  let body;
  if (loading) {
    body = <div className="p-5 sm:p-6" role="status" aria-label="Loading chart"><Skeleton className="h-[260px]" /></div>;
  } else if (!hasData) {
    body = <EmptyState title="No requests in this period" description="Pick a longer time range to see earlier usage." action={emptyAction} className="min-h-[300px]" />;
  } else if (modelMissing) {
    body = (
      <EmptyState
        title="No chart for this model"
        description="Daily figures are kept for the five busiest models. The totals and lists on this page still count this one."
        className="min-h-[300px]"
      />
    );
  } else {
    body = (
      <div className={cn("transition-opacity", fetching && "opacity-60")}>
        {stacked ? <Legend items={chart.items} /> : null}
        <div className="h-[280px] min-w-0 px-2 pb-4 pt-5 sm:px-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%" accessibilityLayer>
              <CartesianGrid vertical={false} {...CHART_GRID} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={CHART_TICK} tickMargin={10} minTickGap={28} interval="preserveStartEnd" />
              <YAxis tickLine={false} axisLine={false} tick={CHART_TICK} tickFormatter={axisTick(metric, max)} width={48} allowDecimals={metric === "cost"} />
              <Tooltip
                cursor={CHART_CURSOR}
                isAnimationActive={false}
                content={<ChartTooltip hideZero={stacked} valueFormatter={(value) => formatValue(metric, value)} />}
              />
              {chart.items.map((item) => (
                <Bar
                  key={item.dataKey}
                  dataKey={item.dataKey}
                  name={item.name}
                  stackId="usage"
                  fill={chartFill(item.color)}
                  stroke={stacked ? "var(--card)" : item.color}
                  strokeWidth={stacked ? gap : 1}
                  radius={stacked ? 0 : [4, 4, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* A table expands to fit its columns even at 1px. Clip the wrapper so
            split series stay accessible without widening the mobile viewport. */}
        <div className="sr-only">
          <table>
            <caption>{field.name} over time</caption>
            <thead>
              <tr>
                <th scope="col">Time</th>
                {chart.items.map((item) => <th key={item.dataKey} scope="col">{item.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {chart.points.map((point, index) => (
                <tr key={`${point.label}-${index}`}>
                  <th scope="row">{point.label}</th>
                  {chart.items.map((item) => <td key={item.dataKey}>{formatValue(metric, point[item.dataKey])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-5 sm:px-6">
        <h2 className="text-base font-semibold text-foreground">Usage over time</h2>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {model ? null : <Toggle size="sm" checked={split} onChange={setSplit} label="Split by model" />}
          <SegmentedControl options={METRICS} value={metric} onChange={setMetric} ariaLabel="Chart metric" />
        </div>
      </div>
      {body}
    </Card>
  );
}

UsageTrendCard.propTypes = {
  points: PropTypes.arrayOf(PropTypes.object).isRequired,
  series: PropTypes.arrayOf(PropTypes.object).isRequired,
  ranking: PropTypes.arrayOf(PropTypes.string),
  model: PropTypes.string,
  loading: PropTypes.bool,
  fetching: PropTypes.bool,
  emptyAction: PropTypes.node,
};
