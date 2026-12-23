"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import ChartTooltip, { CHART_CURSOR_LINE } from "@/shared/components/ChartTooltip";
import EmptyState from "@/shared/components/EmptyState";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { CHART_GRID, CHART_LINE, CHART_TICK } from "@/shared/utils/chartTheme";
import { METRICS, METRIC_BY_VALUE, formatCompact, formatCurrency, formatExact, formatLatency, formatPercent } from "./overviewFormat";

const HEIGHT = 260;
const INPUT_COLOR = "var(--chart-1)";
const OUTPUT_COLOR = "var(--chart-3)";

function Legend({ color, dashed, children }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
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
  const input = Number(stats?.totalPromptTokens) || 0;
  const output = Number(stats?.totalCompletionTokens) || 0;
  const cached = Number(stats?.totalCachedTokens) || 0;
  const status = stats?.byStatus || {};
  const outcomes = Object.values(status).reduce((sum, count) => sum + (Number(count) || 0), 0);
  const latency = stats?.latency?.all;
  const hasData = points.some((point) => (Number(point[metric]) || 0) > 0);

  const figures = [
    ["Spend", formatCurrency(stats?.totalCost), "Estimated from rates"],
    ["Requests", formatExact(stats?.totalRequests), latency?.count > 0 ? `Half finish within ${formatLatency(latency.p50)}, 95% within ${formatLatency(latency.p95)}` : ""],
    ["Tokens", formatCompact(input + output), `${formatCompact(input)} in, ${formatCompact(output)} out, ${formatPercent(input ? (cached / input) * 100 : 0)} of input cached`],
    ["Succeeded", outcomes ? formatPercent(((Number(status.success) || 0) / outcomes) * 100) : "—", outcomes ? `${formatExact(status.error)} failed, ${formatExact(status.rate_limited)} rate limited` : "No requests"],
  ];

  return (
    <section aria-labelledby="traffic" className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="traffic" className="text-lg font-semibold">Traffic and spend</h2>
          <p className="text-sm text-muted-foreground">{periodLabel}</p>
        </div>
        <SegmentedControl ariaLabel="Chart" options={METRICS} value={metric} onChange={setMetric} size="lg" />
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
        {figures.map(([label, value, detail]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-display mt-1 text-2xl">{value}</dd>
            {detail ? <dd className="mt-0.5 text-[13px] text-muted-foreground">{detail}</dd> : null}
          </div>
        ))}
      </dl>
      <div className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6">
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
                  <Area type="monotone" dataKey={metric} name={active.label} stroke={CHART_LINE} fill={CHART_LINE} fillOpacity={0.06} strokeWidth={2} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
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
