"use client";

import { CAPACITY_META } from "@/shared/constants/models";
import Tooltip from "./Tooltip";
import { Icon } from "@/shared/components/ui/icon";
import { cn } from "@/shared/utils/cn";

/** Outlined marks for the capabilities a model has. `size` is the icon size in px. */
export default function CapacityBadges({ caps, className, colorOverride, size = 14 }) {
  const active = Object.keys(CAPACITY_META).filter((key) => caps?.[key]);
  if (active.length === 0) return null;

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {active.map((key) => (
        <Tooltip key={key} text={CAPACITY_META[key].desc}>
          <span
            role="img"
            aria-label={CAPACITY_META[key].label}
            className={cn(
              "inline-flex items-center justify-center rounded-sm border border-border p-1",
              colorOverride || "text-muted-foreground",
            )}
          >
            <Icon name={CAPACITY_META[key].icon} size={size} />
          </span>
        </Tooltip>
      ))}
    </span>
  );
}
