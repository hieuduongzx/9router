import PropTypes from "prop-types";

import { cn } from "@/shared/utils/cn";

/**
 * One cell of the public page grid: a full-width rule below, and the two
 * vertical rules of the column that every section shares.
 */
export default function Section({ id, labelledBy, className, children }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className="scroll-mt-14 border-b border-grid-line px-3 sm:px-6">
      <div className={cn("relative mx-auto w-full max-w-[1080px] border-x border-grid-line px-5 py-16 sm:px-10 sm:py-20 lg:px-16", className)}>
        {children}
      </div>
    </section>
  );
}
Section.propTypes = { id: PropTypes.string, labelledBy: PropTypes.string, className: PropTypes.string, children: PropTypes.node };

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
