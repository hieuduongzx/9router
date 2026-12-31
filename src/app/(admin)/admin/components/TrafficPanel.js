"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";

import EmptyState from "@/shared/components/EmptyState";
import { requestListUrl } from "@/shared/components/TrafficFlow";
import { cn } from "@/shared/utils/cn";
import { CHART_COLORS } from "@/shared/utils/chartTheme";
import TrendChart, { hasTrend } from "./TrendChart";
import { METRIC_BY_VALUE, formatCompact, formatCurrency, formatExact, formatLatency, formatPercent } from "./overviewFormat";

const HEIGHT = 260;
/** Each figure sits on a light patch of its own series colour. */
const TINTS = { cost: "bg-tint-orange", requests: "bg-tint-blue", tokens: "bg-tint-violet" };

/** System totals for the period, and one of them drawn over time. */
export default function TrafficPanel({ stats, points, period, periodLabel }) {
  const [metric, setMetric] = useState("cost");
  const active = METRIC_BY_VALUE[metric];
  const input = Number(stats?.totalPromptTokens) || 0;
  const output = Number(stats?.totalCompletionTokens) || 0;
  const cached = Number(stats?.totalCachedTokens) || 0;
  const status = stats?.byStatus || {};
  const outcomes = Object.values(status).reduce((sum, count) => sum + (Number(count) || 0), 0);
  const latency = stats?.latency?.all;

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
              "flex min-w-0 flex-col px-4 py-3.5 text-left outline-none transition-shadow duration-150 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
              TINTS[figure.id],
              metric === figure.id ? "shadow-[inset_0_-2px_0_var(--series)]" : "hover:shadow-[inset_0_-2px_0_var(--input)]",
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
        {/* The other three switch the chart. This one has no chart, so it leads to the failures behind it. */}
        <Link
          href={requestListUrl(true, period, { status: "error" })}
          className="group flex min-w-0 flex-col bg-tint-green px-4 py-3.5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60"
        >
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden className="size-2 rounded-[2px] bg-chart-success" />
            Succeeded
          </span>
          <span className="font-display mt-1 text-xl leading-7">{outcomes ? formatPercent(((Number(status.success) || 0) / outcomes) * 100) : "—"}</span>
          <span className="mt-0.5 text-xs text-muted-foreground">{outcomes ? `${formatExact(status.error)} failed, ${formatExact(status.rate_limited)} rate limited` : "No requests"}</span>
          <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium">
            <span>View failures</span>
            <ChevronRight aria-hidden className="size-3 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>
      <div className="min-w-0 p-4 sm:px-5">
        {hasTrend(points, metric) ? (
          <TrendChart points={points} metric={metric} periodLabel={periodLabel} height={HEIGHT} />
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

TrafficPanel.propTypes = { stats: PropTypes.object, points: PropTypes.array.isRequired, period: PropTypes.string.isRequired, periodLabel: PropTypes.string.isRequired };
