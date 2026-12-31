"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { CHART_COLORS } from "@/shared/utils/chartTheme";
import { METRICS, METRIC_BY_VALUE, formatPercent } from "./overviewFormat";

const ROWS = 6;
const MORE = 20;

/** The three figures a row is ranked by, from any usage bucket. */
export function toFigures(source) {
  return {
    requests: Number(source.requests) || 0,
    tokens: (Number(source.promptTokens) || 0) + (Number(source.completionTokens) || 0),
    cost: Number(source.cost) || 0,
  };
}

/** The figures the row is not ranked by. A row with a note has room for one of them. */
function summaryOf(row, metric) {
  const parts = METRICS.filter((item) => item.value !== metric).slice(0, row.note ? 1 : undefined).map((item) => {
    const text = item.format(row[item.value]);
    if (item.value === "cost") return text;
    return `${text} ${row[item.value] === 1 ? item.value.slice(0, -1) : item.value}`;
  });
  return parts.map((part, index) => <span key={part}>{index > 0 ? ", " : ""}<span>{part}</span></span>);
}

function RowBody({ row, metric, share, opens }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium" title={row.name} data-i18n-skip={row.generic ? undefined : "true"}>{row.name}</span>
        <span className="flex shrink-0 items-center gap-1 font-semibold tabular-nums">
          {METRIC_BY_VALUE[metric].format(row[metric])}
          {opens ? <ChevronRight aria-hidden className="-mr-1 size-3.5 text-muted-foreground transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" /> : null}
        </span>
      </span>
      <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-secondary">
        <span className="block h-full rounded-full" style={{ backgroundColor: CHART_COLORS[metric], width: `${share}%` }} />
      </span>
      <span className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          {row.note ? <><span data-i18n-skip="true">{row.note}</span>, </> : null}
          {summaryOf(row, metric)}
        </span>
        <span className="shrink-0 tabular-nums">{formatPercent(share)}</span>
      </span>
    </>
  );
}

RowBody.propTypes = { row: PropTypes.object.isRequired, metric: PropTypes.string.isRequired, share: PropTypes.number.isRequired, opens: PropTypes.bool };

/**
 * Rows ranked by one figure, each with its share of the list. A row with an `entity`
 * is a button that hands it to `onOpen`; one without is plain text.
 */
export default function RankedList({ rows, metric, onOpen }) {
  const [limit, setLimit] = useState(ROWS);
  const used = rows.filter((row) => row.requests > 0).sort((a, b) => b[metric] - a[metric] || b.requests - a.requests);
  const total = used.reduce((sum, row) => sum + row[metric], 0);
  const hidden = Math.max(0, used.length - limit);

  return (
    <>
      <ol className="flex flex-col">
        {used.slice(0, limit).map((row) => {
          const share = total > 0 ? (row[metric] / total) * 100 : 0;
          return (
            <li key={row.key} className="min-w-0">
              {row.entity ? (
                <button
                  type="button"
                  data-row={row.key}
                  aria-haspopup="dialog"
                  onClick={(event) => onOpen(row.entity, event.currentTarget)}
                  className="group block w-full rounded-md px-2 py-2 text-left outline-none transition-colors duration-150 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60"
                >
                  <RowBody row={row} metric={metric} share={share} opens />
                </button>
              ) : <div className="px-2 py-2"><RowBody row={row} metric={metric} share={share} /></div>}
            </li>
          );
        })}
      </ol>
      {used.length > ROWS ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-1 w-full text-muted-foreground"
          aria-expanded={hidden === 0}
          onClick={() => setLimit(hidden ? limit + MORE : ROWS)}
        >
          {hidden ? `Show ${Math.min(hidden, MORE)} more` : "Show fewer"}
        </Button>
      ) : null}
    </>
  );
}

RankedList.propTypes = { rows: PropTypes.array.isRequired, metric: PropTypes.string.isRequired, onOpen: PropTypes.func };
