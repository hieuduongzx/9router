"use client";

import { Waypoints } from "lucide-react";

import ProviderIcon from "./ProviderIcon";
import { cn } from "@/shared/utils/cn";

/** Logo of the upstream that serves a member, with a dot when it cannot answer right now. */
export default function MemberIcon({ info, tone, size = 20, className }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      {info?.isRoute ? (
        <Waypoints aria-hidden style={{ width: size * 0.7, height: size * 0.7 }} className="text-muted-foreground" />
      ) : (
        <ProviderIcon
          key={info?.providerId || info?.title}
          providerId={info?.providerId || undefined}
          alt=""
          size={size}
          className="rounded-xs bg-secondary object-contain text-foreground"
          fallbackText={String(info?.providerName || info?.title || "?").slice(0, 2).toUpperCase()}
        />
      )}
      {tone === "error" || tone === "warning" ? (
        <span
          aria-hidden
          className={cn(
            "absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-card",
            tone === "error" ? "bg-destructive" : "bg-warning",
          )}
        />
      ) : null}
    </span>
  );
}
