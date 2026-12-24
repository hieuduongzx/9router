import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowRight } from "lucide-react";

import { cn } from "@/shared/utils/cn";

/** A titled block on a page, with an optional link to where its content lives. */
export default function Panel({ title, href, linkLabel, className, children }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-lg border bg-card", className)}>
      <div className="flex min-h-9 items-center justify-between gap-3 px-4 pb-1 pt-3">
        <h2 className="min-w-0 truncate text-sm font-semibold">{title}</h2>
        {href ? (
          <Link
            href={href}
            className="-mr-1.5 inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-md px-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            {linkLabel}
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}
Panel.propTypes = {
  title: PropTypes.string.isRequired,
  href: PropTypes.string,
  linkLabel: PropTypes.string,
  className: PropTypes.string,
  children: PropTypes.node,
};
