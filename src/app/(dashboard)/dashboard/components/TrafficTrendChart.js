"use client";

import PropTypes from "prop-types";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import ChartTooltip, { CHART_CURSOR_LINE } from "@/shared/components/ChartTooltip";
import { CHART_COLORS, CHART_CURSOR, CHART_GRID, CHART_TICK } from "@/shared/utils/chartTheme";

const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const plainNumber = new Intl.NumberFormat("en");

function formatCompact(value) {
  return compactNumber.format(Number(value) || 0);
}
function formatCurrency(value) {
  const amount = Number(value) || 0;
  return `$${amount.toFixed(amount > 0 && amount < 0.01 ? 4 : 2)}`;
}
function formatAxisCurrency(value) {
  const amount = Number(value) || 0;
  if (amount === 0) return "$0";
  if (amount < 1) return `$${amount.toFixed(2)}`;
  return `$${compactNumber.format(amount)}`;
}

/**
 * One metric per view, each in its data-role colour:
 *   tokens   → stacked input/output areas (violet / blue)
 *   requests → bars (amber)
 *   cost     → area (emerald)
 */
export const TREND_METRICS = [
  { value: "tokens", label: "Tokens" },
  { value: "requests", label: "Requests" },
  { value: "cost", label: "Cost" },
];

export default function TrafficTrendChart({ data, metric = "tokens", height = 260 }) {
  const valueFormatter =
    metric === "cost"
      ? (value) => formatCurrency(value)
      : metric === "requests"
        ? (value) => plainNumber.format(Number(value) || 0)
        : (value) => formatCompact(value);

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
          <CartesianGrid vertical={false} {...CHART_GRID} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={CHART_TICK}
            tickMargin={10}
            minTickGap={20}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={CHART_TICK}
            tickFormatter={metric === "cost" ? formatAxisCurrency : formatCompact}
            allowDecimals={metric === "cost"}
            width={52}
          />
          <Tooltip
            cursor={metric === "requests" ? CHART_CURSOR : CHART_CURSOR_LINE}
            content={<ChartTooltip valueFormatter={valueFormatter} />}
          />
          {metric === "tokens" ? (
            <>
              <Area
                type="monotone"
                dataKey="promptTokens"
                name="Input"
                stackId="tokens"
                stroke={CHART_COLORS.input}
                fill={CHART_COLORS.input}
                fillOpacity={0.22}
                strokeWidth={1.5}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="completionTokens"
                name="Output"
                stackId="tokens"
                stroke={CHART_COLORS.output}
                fill={CHART_COLORS.output}
                fillOpacity={0.22}
                strokeWidth={1.5}
                isAnimationActive={false}
              />
            </>
          ) : null}
          {metric === "requests" ? (
            <Bar
              dataKey="requests"
              name="Requests"
              fill={CHART_COLORS.requests}
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
          ) : null}
          {metric === "cost" ? (
            <Area
              type="monotone"
              dataKey="cost"
              name="Cost"
              stroke={CHART_COLORS.cost}
              fill={CHART_COLORS.cost}
              fillOpacity={0.2}
              strokeWidth={1.75}
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

TrafficTrendChart.propTypes = {
  data: PropTypes.arrayOf(PropTypes.object).isRequired,
  metric: PropTypes.oneOf(["tokens", "requests", "cost"]),
  height: PropTypes.number,
};
