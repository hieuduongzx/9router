"use client";

import Link from "next/link";
import PropTypes from "prop-types";
import { formatCount } from "@/shared/components/usageFormat";

/** A count that opens the requests behind it, or just the count when the list cannot be filtered to them. */
export default function RequestCount({ value, href }) {
  if (!href) return formatCount(value);
  return (
    <Link href={href} className="rounded-sm underline decoration-input underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
      {formatCount(value)}
      <span className="sr-only">View requests</span>
    </Link>
  );
}

RequestCount.propTypes = { value: PropTypes.number, href: PropTypes.string };
