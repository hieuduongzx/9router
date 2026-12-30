"use client";

import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import StatusPill from "./StatusPill";
import { formatCount, formatDateTime, formatDuration, formatMoney, formatRequestCost } from "./usageFormat";

function shortId(value) {
  const id = String(value || "");
  if (!id) return "—";
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

/** Charges are whole cents; listed-rate costs need the extra decimals. */
const showCost = (row) => (row.charged ? formatMoney(row.cost) : formatRequestCost(row.cost));

function Cell({ id, row }) {
  switch (id) {
    case "time":
      return formatDateTime(row.time, { seconds: true });
    case "account":
      return (
        <>
          <span className="block truncate" title={row.account}>{row.account}</span>
          {row.email ? <span className="block truncate text-xs text-muted-foreground" title={row.email}>{row.email}</span> : null}
        </>
      );
    case "apiKey":
      return <span title={row.apiKey}>{row.apiKey}</span>;
    case "model":
      return <span title={row.model}>{row.model || "—"}</span>;
    case "provider":
      return <span title={row.provider}>{row.provider || "—"}</span>;
    case "status":
      return <StatusPill status={row.status} />;
    case "input":
      return formatCount(row.input);
    case "cached":
      return formatCount(row.cached);
    case "cacheWrite":
      return formatCount(row.cacheWrite);
    case "output":
      return formatCount(row.output);
    case "timing":
      return formatDuration(row.durationMs);
    case "cost":
    case "credits":
      return showCost(row);
    case "mode":
      return row.mode || "—";
    case "trace":
      return <code className="font-mono text-xs" title={row.id}>{shortId(row.id)}</code>;
    default:
      return "—";
  }
}

/** Columns that give way first when the card is narrow; the details drawer has them all. */
const NARROW_HIDDEN = {
  timing: "@max-[68rem]:hidden",
  cached: "@max-[68rem]:hidden",
  cacheWrite: "@max-[68rem]:hidden",
  input: "@max-[57rem]:hidden",
  output: "@max-[57rem]:hidden",
};

/** The same with an account and a provider on every row, which need more room. */
const NARROW_HIDDEN_WITH_ACCOUNT = {
  timing: "@max-[80rem]:hidden",
  cached: "@max-[80rem]:hidden",
  cacheWrite: "@max-[80rem]:hidden",
  input: "@max-[70rem]:hidden",
  output: "@max-[70rem]:hidden",
  apiKey: "@max-[70rem]:hidden",
  provider: "@max-[58rem]:hidden",
};

const CELL_CLASS = {
  time: "text-muted-foreground",
  account: "max-w-[180px]",
  apiKey: "max-w-[160px] truncate",
  provider: "max-w-[150px] truncate text-muted-foreground",
  model: "w-full min-w-40 max-w-0 truncate font-semibold",
  timing: "text-muted-foreground",
  mode: "text-muted-foreground",
  cost: "font-semibold",
  credits: "font-semibold",
};

/**
 * The request list used by Usage, an account's page, and Activity. Rows arrive
 * already normalised: `{ id, time, account, email, apiKey, model, provider,
 * status, input, cached, cacheWrite, output, durationMs, cost, charged, mode, source }`.
 * `source` is handed back to `onOpen`. Narrow cards get a stacked list, not a clipped table.
 */
export default function RequestTable({ rows, columns, loading = false, busyId, onOpen, caption }) {
  if (loading) {
    return (
      <div className="grid gap-3 px-5 py-5 sm:px-6" role="status" aria-label="Loading requests">
        {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-9" />)}
      </div>
    );
  }

  const hidden = columns.some((column) => column.id === "account") ? NARROW_HIDDEN_WITH_ACCOUNT : NARROW_HIDDEN;

  return (
    <div className="@container">
      <ul className="divide-y divide-border @min-[47rem]:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              onClick={() => onOpen(row.source)}
              className={cn(
                "flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60",
                busyId === row.id && "opacity-60",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{row.model || "—"}</span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">{row.account || row.apiKey}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{formatDateTime(row.time)}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-sm font-semibold">{showCost(row)}</span>
                <StatusPill status={row.status} />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Table containerClassName="@max-[47rem]:hidden" className="text-sm">
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.id} numeric={column.align === "right"} className={hidden[column.id]}>{column.label}</TableHead>
            ))}
            <TableHead className="w-12"><span className="sr-only">Open</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              onClick={() => onOpen(row.source)}
              className={cn("cursor-pointer", busyId === row.id && "opacity-60")}
            >
              {columns.map((column) => (
                <TableCell key={column.id} numeric={column.align === "right"} className={cn("py-2", CELL_CLASS[column.id], hidden[column.id])}>
                  <Cell id={column.id} row={row} />
                </TableCell>
              ))}
              <TableCell className="py-1 text-right">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Open request ${row.model || ""} ${formatDateTime(row.time)}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(row.source);
                  }}
                >
                  <ChevronRight aria-hidden />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

RequestTable.propTypes = {
  rows: PropTypes.arrayOf(PropTypes.object).isRequired,
  columns: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, label: PropTypes.string, align: PropTypes.string })).isRequired,
  loading: PropTypes.bool,
  busyId: PropTypes.string,
  onOpen: PropTypes.func.isRequired,
  caption: PropTypes.string.isRequired,
};
