"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Check } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
  ariaSort,
} from "@/shared/components/ui/table";
import { formatAgo, formatCompact, formatCount, formatMoney, formatPercent } from "@/shared/components/usageFormat";
import { cn } from "@/shared/utils/cn";
import { CHART_COLORS } from "@/shared/utils/chartTheme";

const VISIBLE_ROWS = 6;
/** The bar compares whichever figure the list is sorted by; name and date sorts fall back to cost. */
const SHARE_FIELDS = new Set(["requests", "totalTokens", "cost"]);

const COLUMNS = [
  { field: "requests", label: "Requests", format: formatCount, className: "max-sm:hidden" },
  { field: "totalTokens", label: "Tokens", format: formatCompact },
  { field: "cost", label: "Cost", format: formatMoney, cellClass: "font-semibold" },
];

/** Ranked list of models or keys. Picking a row filters the whole page to it; picking it again clears that. */
export default function UsageBreakdownCard({ title, nameLabel, rows, loading, sortBy, sortOrder, onSort, selected, onSelect, showLastUsed = false, emptyText }) {
  const [expanded, setExpanded] = useState(false);
  const shareField = SHARE_FIELDS.has(sortBy) ? sortBy : "cost";
  const barColor = CHART_COLORS[shareField === "totalTokens" ? "tokens" : shareField];
  const total = rows.reduce((sum, row) => sum + (Number(row[shareField]) || 0), 0);
  const max = rows.reduce((largest, row) => Math.max(largest, Number(row[shareField]) || 0), 0);
  const visible = expanded ? rows : rows.slice(0, VISIBLE_ROWS);

  const head = (field, label, props) => {
    const direction = sortBy === field ? sortOrder : null;
    return (
      <TableHead key={field} aria-sort={ariaSort(direction)} {...props}>
        <TableSortButton direction={direction} onClick={() => onSort(field)}>{label}</TableSortButton>
      </TableHead>
    );
  };

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <h2 className="px-5 pb-2 pt-5 text-base font-semibold text-foreground sm:px-6">{title}</h2>
      {loading ? (
        <div className="grid gap-3 px-5 pb-6 pt-2 sm:px-6" role="status" aria-label="Loading">
          {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-10" />)}
        </div>
      ) : rows.length === 0 ? (
        <p className="px-5 pb-8 pt-4 text-sm text-muted-foreground sm:px-6">{emptyText}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {head("name", nameLabel, { className: "w-full" })}
              {COLUMNS.map((column) => head(column.field, column.label, { numeric: true, className: column.className }))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => {
              const value = Number(row[shareField]) || 0;
              const isSelected = Boolean(selected) && row.id === selected;
              const unused = !row.requests;
              const note = unused ? "No requests in this period" : showLastUsed && row.lastUsed ? formatAgo(row.lastUsed) : "";
              const label = (
                <>
                  <span className="flex min-w-0 items-center gap-1.5">
                    {isSelected ? <Check aria-hidden className="size-4 shrink-0" /> : null}
                    <span className={cn("truncate", unused ? "text-muted-foreground" : "font-medium text-foreground", isSelected && "font-semibold")}>{row.name}</span>
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    {unused ? null : (
                      <>
                        <span aria-hidden className="h-1.5 w-24 max-w-[calc(100%-3rem)] shrink-0 overflow-hidden rounded-full bg-secondary sm:w-32">
                          <span className="block h-full rounded-full" style={{ backgroundColor: barColor, width: `${max > 0 ? Math.max(2, (value / max) * 100) : 0}%` }} />
                        </span>
                        <span>{formatPercent(value, total)}</span>
                      </>
                    )}
                    {note ? <span className="truncate">{note}</span> : null}
                  </span>
                </>
              );
              return (
                <TableRow key={row.id} data-state={isSelected ? "selected" : undefined}>
                  <TableCell className="w-full max-w-0 py-1.5">
                    {row.isOther ? (
                      <span className="block py-1">{label}</span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        title={isSelected ? `Stop filtering by ${row.name}` : `Show only ${row.name}`}
                        onClick={() => onSelect(isSelected ? "" : row.id)}
                        className="block w-full min-w-0 rounded-sm py-1 text-left outline-none underline-offset-4 hover:[&_.truncate:first-of-type]:underline focus-visible:ring-[3px] focus-visible:ring-ring/60"
                      >
                        {label}
                      </button>
                    )}
                  </TableCell>
                  {COLUMNS.map((column) => (
                    <TableCell key={column.field} numeric className={cn("py-1.5", column.className, unused ? "text-muted-foreground" : column.cellClass)}>
                      {column.format(row[column.field])}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {!loading && rows.length > VISIBLE_ROWS ? (
        <div className="border-t border-border px-3 py-2">
          <Button variant="ghost" size="sm" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
            {expanded ? "Show fewer" : <><span>Show all</span> <span>{rows.length}</span></>}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

UsageBreakdownCard.propTypes = {
  title: PropTypes.string.isRequired,
  nameLabel: PropTypes.string.isRequired,
  rows: PropTypes.arrayOf(PropTypes.object).isRequired,
  loading: PropTypes.bool,
  sortBy: PropTypes.string.isRequired,
  sortOrder: PropTypes.oneOf(["asc", "desc"]).isRequired,
  onSort: PropTypes.func.isRequired,
  selected: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
  showLastUsed: PropTypes.bool,
  emptyText: PropTypes.string.isRequired,
};
