"use client";

import PropTypes from "prop-types";
import { Card } from "@/shared/components/ui/card";
import { formatDuration } from "@/shared/components/usageFormat";

/** Median to slowest 5% per model on one shared scale: which model is slow, and how unpredictable it is. */
export default function ResponseTimesCard({ rows = [] }) {
  const max = Math.max(1, ...rows.map((row) => Number(row.p95) || Number(row.p50) || 0));
  const at = (value) => `${Math.min(100, ((Number(value) || 0) / max) * 100)}%`;
  return (
    <Card className="min-w-0 gap-0 px-5 py-5 sm:px-6">
      <h2 className="text-base font-semibold">Response time by model</h2>
      {rows.length ? (
        <>
          <p className="mt-1 text-[13px] text-muted-foreground">The dot is the median. The bar ends where the slowest 5% begin.</p>
          <ul className="mt-5 flex flex-col gap-4">
            {rows.map((row) => (
              <li key={row.model}>
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="truncate font-medium" title={row.model}>{row.model}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    <span className="text-foreground">{formatDuration(row.p50)}</span>
                    <span className="mx-1">to</span>
                    <span>{formatDuration(row.p95)}</span>
                  </span>
                </div>
                <div aria-hidden className="relative mt-2 mr-1.5 h-2.5">
                  <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
                  <span className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-chart-3" style={{ left: at(row.p50), width: `calc(${at(row.p95)} - ${at(row.p50)})` }} />
                  <span className="absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: at(row.p50), marginLeft: -5 }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No timed requests in this period. Timing comes from request logging, which is set in Settings.</p>
      )}
    </Card>
  );
}

ResponseTimesCard.propTypes = { rows: PropTypes.array };
