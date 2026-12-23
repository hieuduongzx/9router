"use client";

import PropTypes from "prop-types";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

import Select from "@/shared/components/Select";
import { Button } from "@/shared/components/ui/button";
import { ACCOUNT_PAGE_SIZE_OPTIONS, getConnectionsPageRange } from "./utils";

/** Nothing to page through below the smallest page size, so it stays out of the way. */
export default function QuotaPagination({ pagination, pageSize, disabled, onPage, onPageSize }) {
  if (pagination.total <= ACCOUNT_PAGE_SIZE_OPTIONS[0]) return null;
  const { start, end } = getConnectionsPageRange(pagination);
  const atStart = disabled || pagination.page <= 1;
  const atEnd = disabled || pagination.page >= pagination.totalPages;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border px-5 py-3 sm:px-6">
      <p className="mr-auto text-[13px] text-muted-foreground">
        <span>{start}-{end}</span> <span>of</span> <span>{pagination.total}</span>
      </p>
      <Select
        aria-label="Accounts per page"
        value={String(pageSize)}
        onChange={(event) => onPageSize(Number(event.target.value))}
        options={ACCOUNT_PAGE_SIZE_OPTIONS.map((size) => ({ value: String(size), label: `${size} per page` }))}
        className="w-36"
      />
      <div className="flex items-center gap-1">
        <Button size="icon" variant="ghost" onClick={() => onPage(1)} disabled={atStart} aria-label="First page"><ChevronsLeft aria-hidden /></Button>
        <Button size="icon" variant="ghost" onClick={() => onPage(pagination.page - 1)} disabled={atStart} aria-label="Previous page"><ChevronLeft aria-hidden /></Button>
        <span className="px-2 text-[13px]">{pagination.page} / {pagination.totalPages}</span>
        <Button size="icon" variant="ghost" onClick={() => onPage(pagination.page + 1)} disabled={atEnd} aria-label="Next page"><ChevronRight aria-hidden /></Button>
        <Button size="icon" variant="ghost" onClick={() => onPage(pagination.totalPages)} disabled={atEnd} aria-label="Last page"><ChevronsRight aria-hidden /></Button>
      </div>
    </div>
  );
}

QuotaPagination.propTypes = {
  pagination: PropTypes.shape({
    page: PropTypes.number,
    pageSize: PropTypes.number,
    total: PropTypes.number,
    totalPages: PropTypes.number,
  }).isRequired,
  pageSize: PropTypes.number.isRequired,
  disabled: PropTypes.bool,
  onPage: PropTypes.func.isRequired,
  onPageSize: PropTypes.func.isRequired,
};
