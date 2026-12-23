"use client";

import PropTypes from "prop-types";
import { cn } from "@/shared/utils/cn";

/**
 * Request status tag. Shared by both request tables so they can never drift
 * apart, and themed through the semantic status tokens rather than hardcoded
 * palette colours. Shape matches `ui/badge` (`rounded-md`, hairline border,
 * `/10` tint) with a 6px status dot so the state reads before the label does.
 *
 * Accepts the loose status values the two sources produce: "success"/"ok" (in
 * any case), a raw "200", "rate_limited"/"error_429", "error_<code>", and
 * empty/"-" for records whose status was not recorded — the last renders
 * neutral rather than red, since "not recorded" is not the same claim as
 * "failed".
 */
const TONES = {
  failed: { box: "border-destructive/25 bg-destructive/10 text-destructive", dot: "bg-destructive" },
  unknown: { box: "border-border bg-muted text-muted-foreground", dot: "bg-muted-foreground" },
  completed: { box: "border-success/25 bg-success/10 text-success", dot: "bg-success" },
  rateLimited: { box: "border-warning/25 bg-warning/10 text-warning", dot: "bg-warning" },
};

export function getStatusTone(status) {
  const value = String(status ?? "").trim().toLowerCase();
  const unknown = value === "" || value === "-";
  const completed = value.includes("success") || value === "ok" || value === "200";
  // A 429 is capacity, not a broken request: it gets its own tone so it reads
  // differently from a hard failure, matching the "Rate limited" outcome filter.
  const rateLimited = !completed && (value.includes("429") || value.includes("rate"));
  const code = value.match(/(\d{3})/)?.[1];

  if (unknown) return { key: "unknown", label: "Unknown" };
  if (completed) return { key: "completed", label: "Completed" };
  if (rateLimited) return { key: "rateLimited", label: "Rate limited" };
  return { key: "failed", label: code ? `Failed · ${code}` : "Failed" };
}

export default function StatusPill({ status, className }) {
  const { key, label } = getStatusTone(status);
  const tone = TONES[key];

  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 font-mono text-[11px] font-medium",
        tone.box,
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} />
      {label}
    </span>
  );
}

StatusPill.propTypes = {
  status: PropTypes.string,
  className: PropTypes.string,
};
