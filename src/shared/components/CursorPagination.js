"use client";

import PropTypes from "prop-types";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { Button } from "@/shared/components/ui/button";

const PAGE_WINDOW = 1;

/** Compact page list: `1 … 4 [5] 6 … 12`. */
function pageItems(page, totalPages) {
  if (totalPages <= 0) return [];
  const items = new Set([1, totalPages]);
  for (let i = page - PAGE_WINDOW; i <= page + PAGE_WINDOW; i++) {
    if (i >= 1 && i <= totalPages) items.add(i);
  }
  const sorted = [...items].sort((a, b) => a - b);
  const out = [];
  let prev = 0;
  for (const n of sorted) {
    if (prev && n - prev > 1) out.push("…");
    out.push(n);
    prev = n;
  }
  return out;
}

/** Row count, rows-per-page select, and Newer / page numbers / Older. */
export default function CursorPagination({
  count,
  page,
  pageSize,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  className,
}) {
  const pages = pageItems(page, totalPages);

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6", className)}>
      <div className="flex items-center gap-4 text-[13px] text-muted-foreground">
        <span>
          {count} {count === 1 ? "row" : "rows"}
        </span>
        {onPageSizeChange && (
          <label className="flex items-center gap-2">
            <span>Per page</span>
            <span className="relative inline-flex">
              <select
                value={pageSize}
                onChange={(event) => onPageSizeChange(Number(event.target.value))}
                className="h-8 appearance-none rounded-md border border-input bg-card pl-2.5 pr-7 text-[13px] text-foreground outline-none hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2" />
            </span>
          </label>
        )}
      </div>

      {totalPages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Newer requests">
            <ChevronLeft aria-hidden />
            Newer
          </Button>
          <span className="flex items-center gap-1 max-sm:hidden">
            {pages.map((item, index) =>
              item === "…" ? (
                <span key={`gap-${index}`} aria-hidden className="px-1 text-[13px] text-muted-foreground">…</span>
              ) : (
                <Button
                  key={item}
                  variant={item === page ? "secondary" : "ghost"}
                  size="sm"
                  className="min-w-8 px-2"
                  onClick={() => onPageChange(item)}
                  aria-label={`Page ${item}`}
                  aria-current={item === page ? "page" : undefined}
                >
                  {item}
                </Button>
              ),
            )}
          </span>
          <Button variant="outline" size="sm" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages} aria-label="Older requests">
            Older
            <ChevronRight aria-hidden />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

CursorPagination.propTypes = {
  count: PropTypes.number.isRequired,
  page: PropTypes.number.isRequired,
  pageSize: PropTypes.number.isRequired,
  totalPages: PropTypes.number.isRequired,
  onPageChange: PropTypes.func.isRequired,
  onPageSizeChange: PropTypes.func,
  pageSizeOptions: PropTypes.arrayOf(PropTypes.number),
  className: PropTypes.string,
};
