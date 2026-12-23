"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";

/**
 * In-page sub-header / toolbar.
 *
 * The shell `Header` already shows the route title and breadcrumbs, so this is
 * the page's own row underneath it: an optional section title + description on
 * the left, right-aligned primary actions, and an optional full-width filter
 * bar below. Pages use this instead of inventing ad-hoc header rows, so every
 * screen's controls sit in the same place at the same height.
 *
 *   <PageHeader
 *     title="System overview"
 *     description="All accounts, last 24 hours"
 *     actions={<><PeriodDropdown … /><Button …>Refresh</Button></>}
 *     filters={<UsageFilterBar … />}
 *   />
 *
 * `as` sets the heading level (default `h2`, since the shell header owns `h1`).
 */
export default function PageHeader({
  title,
  description,
  actions,
  filters,
  meta,
  as: Heading = "h2",
  className,
  id,
}) {
  const hasLead = Boolean(title || description || meta);
  return (
    <div data-slot="page-header" className={cn("flex min-w-0 flex-col gap-3", className)}>
      {hasLead || actions ? (
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {hasLead ? (
            <div className="min-w-0">
              {title ? (
                <div className="flex min-w-0 items-center gap-2">
                  <Heading id={id} className="truncate text-base font-semibold tracking-tight">
                    {title}
                  </Heading>
                  {meta}
                </div>
              ) : (
                meta
              )}
              {description ? (
                <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
              ) : null}
            </div>
          ) : (
            <span aria-hidden />
          )}
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      {filters ? <div className="min-w-0">{filters}</div> : null}
    </div>
  );
}

PageHeader.propTypes = {
  title: PropTypes.node,
  description: PropTypes.node,
  actions: PropTypes.node,
  filters: PropTypes.node,
  meta: PropTypes.node,
  as: PropTypes.elementType,
  className: PropTypes.string,
  id: PropTypes.string,
};
