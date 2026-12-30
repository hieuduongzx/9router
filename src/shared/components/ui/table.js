"use client";

import { createContext, useContext } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { cn } from "@/shared/utils/cn";

/**
 * Table primitives. `Table` brings its own horizontal scroll container because
 * every dashboard table needs one on a narrow viewport and forgetting it is how
 * a page ends up with a horizontally clipped row.
 *
 * The container is also a size container: hide a column with `@max-[60rem]:hidden`
 * on its head and cells. Screen breakpoints are wrong here, because the sidebar
 * and the page's maximum width leave a table much narrower than the screen.
 *
 * Density and header behaviour are table-level props so a call site never has
 * to repeat padding on every cell:
 *   `dense`        32px rows (`h-8` head, `py-1.5` cells) for telemetry lists
 *   `stickyHeader` pins `<thead>` to the top of the scroll container; pair it
 *                  with a height-bounded `containerClassName` (e.g. `max-h-96`)
 *
 * Numeric columns: pass `numeric` to `TableHead` / `TableCell` for right
 * alignment + `tabular-nums`, so columns of figures line up.
 */
const TableContext = createContext({ dense: false, stickyHeader: false });

function Table({ className, containerClassName, dense = false, stickyHeader = false, ...props }) {
  return (
    <TableContext.Provider value={{ dense, stickyHeader }}>
      <div
        data-slot="table-container"
        className={cn(
          "@container relative w-full overflow-x-auto",
          stickyHeader && "overflow-y-auto",
          containerClassName,
        )}
      >
        <table
          data-slot="table"
          data-dense={dense ? "" : undefined}
          className={cn("w-full caption-bottom text-sm", className)}
          {...props}
        />
      </div>
    </TableContext.Provider>
  );
}

function TableHeader({ className, ...props }) {
  const { stickyHeader } = useContext(TableContext);
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "thead-data",
        // A sticky head needs an opaque fill or rows scroll visibly beneath it.
        stickyHeader && "sticky top-0 z-10 bg-card",
        className,
      )}
      {...props}
    />
  );
}

function TableBody({ className, ...props }) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("tbody-data", className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)}
      {...props}
    />
  );
}

function TableRow({ className, interactive = false, ...props }) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "data-[state=selected]:bg-muted",
        interactive && "cursor-pointer focus-visible:bg-muted/60 focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, numeric = false, scope = "col", ...props }) {
  const { dense } = useContext(TableContext);
  return (
    <th
      data-slot="table-head"
      scope={scope}
      className={cn(
        "whitespace-nowrap px-3 text-left first:pl-4 last:pr-4 align-middle text-xs text-muted-foreground",
        dense ? "h-7" : "h-9",
        numeric && "text-right",
        "[&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, numeric = false, ...props }) {
  const { dense } = useContext(TableContext);
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "whitespace-nowrap px-3 align-middle first:pl-4 last:pr-4",
        dense ? "py-1.5" : "py-2.5",
        numeric && "text-right tabular-nums",
        "[&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className,
      )}
      {...props}
    />
  );
}

function TableCaption({ className, ...props }) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

/**
 * Sortable column header control. Render it inside a `TableHead` and set
 * `aria-sort` on that `TableHead` from the same `direction` so screen readers
 * hear the current order:
 *
 *   <TableHead aria-sort={ariaSort(dir)}>
 *     <TableSortButton direction={dir} onClick={toggle}>Cost</TableSortButton>
 *   </TableHead>
 *
 * `direction` is "asc" | "desc" | null (unsorted).
 */
function TableSortButton({ direction = null, className, children, ...props }) {
  const SortIcon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ChevronsUpDown;
  return (
    <button
      type="button"
      data-slot="table-sort-button"
      className={cn(
        "-mx-1.5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium outline-none transition-colors",
        "hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60",
        direction ? "text-foreground" : "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <SortIcon aria-hidden className={cn("size-3 shrink-0", !direction && "opacity-60")} />
    </button>
  );
}

/** Maps a sort direction to the `aria-sort` value for the owning `<th>`. */
function ariaSort(direction) {
  if (direction === "asc") return "ascending";
  if (direction === "desc") return "descending";
  return "none";
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
  ariaSort,
};
