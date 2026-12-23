"use client";

import PropTypes from "prop-types";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { Button } from "@/shared/components/ui/button";

const MAX_NUMBERS = 5;

function pageWindow(current, total) {
  const end = Math.min(total, Math.max(1, current - 2) + MAX_NUMBERS - 1);
  const start = Math.max(1, end - MAX_NUMBERS + 1);
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
}

/** Pagination for lists held in memory: "1–20 of 134", rows per page, page numbers. */
export default function Pagination({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  className,
}) {
  const totalPages = Math.ceil(totalItems / pageSize);
  const startItem = totalItems > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const numbers = pageWindow(currentPage, totalPages);

  const numberButton = (page) => (
    <Button
      key={page}
      variant={page === currentPage ? "secondary" : "ghost"}
      size="sm"
      className={cn("min-w-8 px-2", page !== currentPage && "max-sm:hidden")}
      onClick={() => onPageChange(page)}
      aria-label={`Page ${page}`}
      aria-current={page === currentPage ? "page" : undefined}
    >
      {page}
    </Button>
  );
  const gap = (key) => <span key={key} aria-hidden className="px-1 text-muted-foreground max-sm:hidden">…</span>;

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 py-3 text-[13px] text-muted-foreground", className)}>
      <div className="flex items-center gap-4">
        {totalItems > 0 ? (
          <span>
            <span className="font-semibold text-foreground">{startItem}–{endItem}</span> of {totalItems}
          </span>
        ) : null}
        {onPageSizeChange ? (
          <label className="flex items-center gap-2">
            <span>Per page</span>
            <span className="relative inline-flex">
              <select
                value={pageSize}
                onChange={(event) => onPageSizeChange(Number(event.target.value))}
                className="h-8 appearance-none rounded-md border border-input bg-card pl-2.5 pr-7 text-foreground outline-none hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35"
              >
                {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2" />
            </span>
          </label>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page">
            <ChevronLeft aria-hidden />
          </Button>
          {numbers[0] > 1 ? numberButton(1) : null}
          {numbers[0] > 2 ? gap("start") : null}
          {numbers.map(numberButton)}
          {numbers[numbers.length - 1] < totalPages - 1 ? gap("end") : null}
          {numbers[numbers.length - 1] < totalPages ? numberButton(totalPages) : null}
          <Button variant="outline" size="icon-sm" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} aria-label="Next page">
            <ChevronRight aria-hidden />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

Pagination.propTypes = {
  currentPage: PropTypes.number.isRequired,
  pageSize: PropTypes.number.isRequired,
  totalItems: PropTypes.number.isRequired,
  onPageChange: PropTypes.func.isRequired,
  onPageSizeChange: PropTypes.func,
  pageSizeOptions: PropTypes.arrayOf(PropTypes.number),
  className: PropTypes.string,
};
