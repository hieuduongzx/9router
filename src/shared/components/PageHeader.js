"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";

/**
 * Section header inside a page: title, one-line description, controls on the
 * right, filters underneath. The shell already prints the page title (`h1`), so
 * use `PageActions` for page-level actions and this only for sections.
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
                  <Heading id={id} className="truncate text-lg font-bold tracking-[-0.015em]">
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
