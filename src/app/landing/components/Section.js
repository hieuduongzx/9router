import PropTypes from "prop-types";

import { cn } from "@/shared/utils/cn";

/**
 * One cell of the public page grid: a full-width rule below, and the two
 * vertical rules of the column that every section shares. `fill` takes the
 * height a short page has left.
 */
export default function Section({ id, labelledBy, className, fill = false, children }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("scroll-mt-14 border-b border-grid-line px-3 sm:px-6", fill && "flex flex-1 flex-col")}>
      <div className={cn(fill && "flex-1", "relative mx-auto w-full max-w-[1080px] border-x border-grid-line px-5 py-16 sm:px-10 sm:py-20 lg:px-16", className)}>
        {children}
      </div>
    </section>
  );
}
Section.propTypes = { id: PropTypes.string, labelledBy: PropTypes.string, className: PropTypes.string, fill: PropTypes.bool, children: PropTypes.node };

export function SectionHeading({ id, title, children }) {
  return (
    <div className="max-w-[62ch]">
      <h2 id={id} className="font-headline text-2xl leading-8 sm:text-[1.75rem] sm:leading-9">{title}</h2>
      {children ? <p className="mt-3 text-pretty text-base text-muted-foreground">{children}</p> : null}
    </div>
  );
}
SectionHeading.propTypes = { id: PropTypes.string, title: PropTypes.node.isRequired, children: PropTypes.node };

/** Public buttons speak in the headline face. */
export const PUBLIC_BUTTON = "font-label rounded-sm uppercase shadow-none";
