import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

/** One block of the narrow column beside a page: heading, one line of summary, content. */
export default function AsideSection({ title, summary, href, children }) {
  return (
    <section aria-label={title} className="min-w-0 border-t pt-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{summary}</p>
        </div>
        {href ? <Button asChild variant="outline" size="sm"><Link href={href}>Details<ChevronRight /></Link></Button> : null}
      </div>
      {children}
    </section>
  );
}
AsideSection.propTypes = { title: PropTypes.string.isRequired, summary: PropTypes.node, href: PropTypes.string, children: PropTypes.node };
