"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";
import BrandMark from "./BrandMark";

const TONES = {
  green: "bg-field text-field-foreground",
  yellow: "bg-denom-yellow text-denom-ink",
  coral: "bg-denom-coral text-denom-ink",
  sky: "bg-denom-sky text-denom-ink",
  pink: "bg-denom-pink text-denom-ink",
  mint: "bg-denom-mint text-denom-ink",
};

/**
 * The product's one signature object: a flat prepaid card with a printed figure.
 * It stands for something the account holds (its balance, one key). Use it at
 * most once per app screen; it is not a container for ordinary content.
 */
export default function PrepaidCard({ tone = "green", label, figure, note, children, footer, className, ...props }) {
  return (
    <div
      data-slot="prepaid-card"
      className={cn(
        "relative flex min-h-48 flex-col justify-between gap-5 overflow-hidden rounded-xl p-5 sm:p-6",
        TONES[tone] || TONES.green,
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm font-semibold">{label}</p>
        <BrandMark className="size-7 shrink-0" tone="current" />
      </div>
      <div className="min-w-0">
        {figure != null ? <p className="font-denom truncate text-[clamp(2.25rem,7cqi+1.25rem,3.5rem)]">{figure}</p> : null}
        {note ? <p className="mt-2 text-sm font-medium">{note}</p> : null}
        {children}
      </div>
      {footer}
    </div>
  );
}

PrepaidCard.propTypes = {
  tone: PropTypes.oneOf(Object.keys(TONES)),
  label: PropTypes.node,
  figure: PropTypes.node,
  note: PropTypes.node,
  children: PropTypes.node,
  footer: PropTypes.node,
  className: PropTypes.string,
};
