"use client";

import { useId } from "react";
import PropTypes from "prop-types";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import ChartTooltip, { CHART_CURSOR_LINE } from "@/shared/components/ChartTooltip";
import { CHART_COLORS, CHART_GRID, CHART_TICK } from "@/shared/utils/chartTheme";
import { METRIC_BY_VALUE, formatCompact, formatCurrency } from "./overviewFormat";

const INPUT_COLOR = CHART_COLORS.input;
const OUTPUT_COLOR = CHART_COLORS.output;

function Legend({ color, dashed, children }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <svg aria-hidden width="20" height="4"><line x1="0" y1="2" x2="20" y2="2" stroke={color} strokeWidth="2" strokeDasharray={dashed ? "5 3" : undefined} /></svg>
      <span>{children}</span>
    </span>
  );
}

Legend.propTypes = { color: PropTypes.string, dashed: PropTypes.bool, children: PropTypes.node };

/** Whether `metric` has anything to draw. */
export const hasTrend = (points, metric) => points.some((point) => (Number(point[metric]) || 0) > 0);

/** Spend, requests or tokens over time. Tokens are drawn as input and output. */
export default function TrendChart({ points, metric, periodLabel, height }) {
  const fillId = `trend-${useId().replace(/[^\w-]/g, "")}`;
  const active = METRIC_BY_VALUE[metric];
  const color = CHART_COLORS[metric];
  // A line needs two points; the first day of a server's history has one.
  const dot = points.length === 1 ? { r: 3 } : false;
  return (
    <>
      {metric === "tokens" ? (
        <div className="mb-3 flex flex-wrap gap-4">
          <Legend color={INPUT_COLOR}>Input tokens</Legend>
          <Legend color={OUTPUT_COLOR} dashed>Output tokens</Legend>
        </div>
      ) : null}
      <div role="img" aria-label={`${active.label} over time, ${periodLabel.toLowerCase()}`} style={{ height }} className="w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.24} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} {...CHART_GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={CHART_TICK} tickMargin={10} minTickGap={24} />
            <YAxis tickLine={false} axisLine={false} tick={CHART_TICK} tickFormatter={metric === "cost" ? formatCurrency : formatCompact} allowDecimals={metric === "cost"} width={52} />
            <Tooltip cursor={CHART_CURSOR_LINE} content={<ChartTooltip valueFormatter={(value) => active.format(value)} />} />
            {metric === "tokens" ? (
              [
                <Line key="input" type="monotone" dataKey="promptTokens" name="Input" stroke={INPUT_COLOR} strokeWidth={2} dot={dot} activeDot={{ r: 3 }} isAnimationActive={false} />,
                <Line key="output" type="monotone" dataKey="completionTokens" name="Output" stroke={OUTPUT_COLOR} strokeWidth={2} strokeDasharray="5 3" dot={dot} activeDot={{ r: 3 }} isAnimationActive={false} />,
              ]
            ) : (
              <Area type="monotone" dataKey={metric} name={active.label} stroke={color} fill={`url(#${fillId})`} strokeWidth={2} dot={dot} activeDot={{ r: 3 }} isAnimationActive={false} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

TrendChart.propTypes = {
  points: PropTypes.array.isRequired,
  metric: PropTypes.oneOf(["cost", "requests", "tokens"]).isRequired,
  periodLabel: PropTypes.string.isRequired,
  height: PropTypes.number.isRequired,
};
