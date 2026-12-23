"use client";

import { useEffect, useState } from "react";
import { cn } from "@/shared/utils/cn";
import { getLobeIconUrl, normalizeLobeIconKey } from "@/shared/utils/lobeIcons";

/** Brand logo on a white chip in both themes: the light artwork is the one every brand ships. */
export default function LobeProviderIcon({ iconKey, name, className }) {
  const normalizedKey = normalizeLobeIconKey(iconKey);
  const [useColor, setUseColor] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUseColor(true);
    setFailed(false);
  }, [normalizedKey]);

  const fallback = String(name || "?").trim().slice(0, 1).toUpperCase() || "?";

  return (
    <span
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-white text-xs font-bold text-denom-ink ring-1 ring-inset ring-black/8",
        className,
      )}
      aria-hidden="true"
    >
      {!normalizedKey || failed ? (
        fallback
      ) : (
        <img
            src={getLobeIconUrl(normalizedKey, "light", useColor)}
            alt=""
            className="size-full object-contain p-1"
            onError={() => {
              if (useColor) setUseColor(false);
              else setFailed(true);
            }}
          />
      )}
    </span>
  );
}
