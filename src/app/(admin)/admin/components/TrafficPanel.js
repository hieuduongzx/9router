"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import ChartTooltip, { CHART_CURSOR_LINE } from "@/shared/components/ChartTooltip";
import EmptyState from "@/shared/components/EmptyState";
import { cn } from "@/shared/utils/cn";
import { CHART_COLORS, CHART_GRID, CHART_TICK } from "@/shared/utils/chartTheme";
import { METRIC_BY_VALUE, formatCompact, formatCurrency, formatExact, formatLatency, formatPercent } from "./overviewFormat";

const HEIGHT = 260;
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

/** System totals for the period, and one of them drawn over time. */
export default function TrafficPanel({ stats, points, periodLabel }) {
  const [metric, setMetric] = useState("cost");
  const active = METRIC_BY_VALUE[metric];
  const seriesColor = CHART_COLORS[metric];
  const input = Number(stats?.totalPromptTokens) || 0;
  const output = Number(stats?.totalCompletionTokens) || 0;
  const cached = Number(stats?.totalCachedTokens) || 0;
  const status = stats?.byStatus || {};
  const outcomes = Object.values(status).reduce((sum, count) => sum + (Number(count) || 0), 0);
  const latency = stats?.latency?.all;
  const hasData = points.some((point) => (Number(point[metric]) || 0) > 0);

  const figures = [
    { id: "cost", label: "Spend", value: formatCurrency(stats?.totalCost), detail: "Estimated from rates" },
    { id: "requests", label: "Requests", value: formatExact(stats?.totalRequests), detail: latency?.count > 0 ? `Half finish within ${formatLatency(latency.p50)}, 95% within ${formatLatency(latency.p95)}` : "" },
    { id: "tokens", label: "Tokens", value: formatCompact(input + output), detail: `${formatCompact(input)} in, ${formatCompact(output)} out, ${formatPercent(input ? (cached / input) * 100 : 0)} of input cached` },
  ];

  return (
    <section aria-label="Traffic and spend" className="min-w-0 overflow-hidden rounded-lg border bg-card">
      <div className="grid grid-cols-2 gap-px border-b bg-border lg:grid-cols-4">
        {figures.map((figure) => (
          <button
            key={figure.id}
            type="button"
            aria-pressed={metric === figure.id}
            style={{ "--series": CHART_COLORS[figure.id] }}
            onClick={() => setMetric(figure.id)}
            className={cn(
              "flex min-w-0 flex-col px-4 py-3.5 text-left outline-none transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
              metric === figure.id ? "bg-card shadow-[inset_0_2px_0_var(--series)]" : "bg-muted hover:bg-secondary",
            )}
          >
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span aria-hidden className="size-2 rounded-[2px] bg-[var(--series)]" />
              {figure.label}
            </span>
            <span className="font-display mt-1 text-xl leading-7">{figure.value}</span>
            <span className="mt-0.5 text-xs text-muted-foreground">{figure.detail}</span>
          </button>
        ))}
        <div className="flex min-w-0 flex-col bg-muted px-4 py-3.5">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden className="size-2 rounded-[2px] bg-chart-success" />
            Succeeded
          </span>
          <span className="font-display mt-1 text-xl leading-7">{outcomes ? formatPercent(((Number(status.success) || 0) / outcomes) * 100) : "—"}</span>
          <span className="mt-0.5 text-xs text-muted-foreground">{outcomes ? `${formatExact(status.error)} failed, ${formatExact(status.rate_limited)} rate limited` : "No requests"}</span>
        </div>
      </div>
      <div className="min-w-0 p-4 sm:px-5">
        {metric === "tokens" && hasData ? (
          <div className="mb-3 flex flex-wrap gap-4">
            <Legend color={INPUT_COLOR}>Input tokens</Legend>
            <Legend color={OUTPUT_COLOR} dashed>Output tokens</Legend>
          </div>
        ) : null}
        {hasData ? (
          <div role="img" aria-label={`${active.label} over time, ${periodLabel.toLowerCase()}`} style={{ height: HEIGHT }} className="w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="traffic-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={seriesColor} stopOpacity={0.24} />
                    <stop offset="100%" stopColor={seriesColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} {...CHART_GRID} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={CHART_TICK} tickMargin={10} minTickGap={24} />
                <YAxis tickLine={false} axisLine={false} tick={CHART_TICK} tickFormatter={metric === "cost" ? formatCurrency : formatCompact} allowDecimals={metric === "cost"} width={52} />
                <Tooltip cursor={CHART_CURSOR_LINE} content={<ChartTooltip valueFormatter={(value) => active.format(value)} />} />
                {metric === "tokens" ? (
                  [
                    <Line key="input" type="monotone" dataKey="promptTokens" name="Input" stroke={INPUT_COLOR} strokeWidth={2} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />,
                    <Line key="output" type="monotone" dataKey="completionTokens" name="Output" stroke={OUTPUT_COLOR} strokeWidth={2} strokeDasharray="5 3" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />,
                  ]
                ) : (
                  <Area type="monotone" dataKey={metric} name={active.label} stroke={seriesColor} fill="url(#traffic-fill)" strokeWidth={2} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="grid place-items-center" style={{ minHeight: HEIGHT }}>
            <EmptyState
              compact
              title={Number(stats?.totalRequests) > 0 ? `No ${active.label.toLowerCase()} recorded in this period` : "No traffic in this period"}
              description="Requests from every account appear here as they finish."
            />
          </div>
        )}
      </div>
    </section>
  );
}

TrafficPanel.propTypes = { stats: PropTypes.object, points: PropTypes.array.isRequired, periodLabel: PropTypes.string.isRequired };
