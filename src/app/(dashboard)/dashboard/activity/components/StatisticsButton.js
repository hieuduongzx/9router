"use client";

import { useRef, useState } from "react";
import PropTypes from "prop-types";
import UsageDrilldown from "@/app/(admin)/admin/components/UsageDrilldown";
import { cn } from "@/shared/utils/cn";

/** A name that opens its statistics over the page, as the rankings on the overview do. */
export default function StatisticsButton({ entity, period, className, children }) {
  const [opened, setOpened] = useState(null);
  const buttonRef = useRef(null);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpened((last) => ({ isOpen: true, visit: (last?.visit || 0) + 1 }))}
        className={cn("max-w-full truncate rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60", className)}
      >
        {children}
      </button>
      {opened ? (
        <UsageDrilldown
          key={opened.visit}
          isOpen={opened.isOpen}
          entity={entity}
          initialPeriod={period}
          initialMetric="cost"
          returnFocusTo={buttonRef}
          onClose={() => setOpened((last) => ({ ...last, isOpen: false }))}
        />
      ) : null}
    </>
  );
}

StatisticsButton.propTypes = {
  entity: PropTypes.object.isRequired,
  period: PropTypes.string.isRequired,
  className: PropTypes.string,
  children: PropTypes.node,
};
