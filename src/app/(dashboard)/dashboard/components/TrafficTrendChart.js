"use client";

import PropTypes from "prop-types";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import ChartTooltip from "@/shared/components/ChartTooltip";
import { CHART_COLORS, CHART_CURSOR, CHART_GRID, CHART_LINE, CHART_TICK } from "@/shared/utils/chartTheme";
import { formatCompact, formatCount, formatUsd } from "./format";

function formatAxisUsd(value) {
  const amount = Number(value) || 0;
  if (amount === 0) return "$0";
  return amount < 100 ? formatUsd(amount) : `$${formatCompact(amount)}`;
}

const METRICS = {
  cost: { format: formatUsd, axis: formatAxisUsd, series: [{ dataKey: "cost", name: "Spend", color: CHART_LINE }] },
  requests: { format: formatCount, axis: formatCompact, series: [{ dataKey: "requests", name: "Calls", color: CHART_LINE }] },
  tokens: {
    format: formatCompact,
    axis: formatCompact,
    series: [
      { dataKey: "promptTokens", name: "Input", color: CHART_COLORS.input },
      { dataKey: "completionTokens", name: "Output", color: CHART_COLORS.output },
    ],
  },
};

/** One metric over time, as bars. Tokens stack input under output with a gap between. */
export default function TrafficTrendChart({ data, metric = "cost", height = 240 }) {
  const { format, axis, series } = METRICS[metric];

  return (
    <div className="w-full min-w-0">
      {series.length > 1 ? (
        <ul className="mb-2 flex gap-4 px-1 text-[13px] text-muted-foreground">
          {series.map((item) => (
            <li key={item.dataKey} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[2px]" style={{ backgroundColor: item.color }} />
              {item.name}
            </li>
          ))}
        </ul>
      ) : null}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} {...CHART_GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={CHART_TICK} tickMargin={10} minTickGap={20} />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={CHART_TICK}
              tickFormatter={axis}
              allowDecimals={metric === "cost"}
              width={48}
            />
            <Tooltip cursor={CHART_CURSOR} content={<ChartTooltip valueFormatter={(value) => format(value)} />} />
            {series.map((item, index) => (
              <Bar
                key={item.dataKey}
                dataKey={item.dataKey}
                name={item.name}
                stackId="metric"
                fill={item.color}
                stroke={series.length > 1 ? "var(--card)" : undefined}
                strokeWidth={series.length > 1 ? 1 : 0}
                radius={index === series.length - 1 ? [3, 3, 0, 0] : 0}
                maxBarSize={36}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

TrafficTrendChart.propTypes = {
  data: PropTypes.arrayOf(PropTypes.object).isRequired,
  metric: PropTypes.oneOf(["cost", "requests", "tokens"]),
  height: PropTypes.number,
};
