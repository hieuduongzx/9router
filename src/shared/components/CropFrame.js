"use client";

import { cn } from "@/shared/utils/cn";

/**
 * DEPRECATED corner-bracket ornament. The unified design system retires it
 * (DESIGN.md → Shape); it stays only until Landing and Login are rebuilt in
 * redesign phase 6, which removes this file and its `.crop-frame` CSS.
 * Do not add new usages.
 */
export default function CropFrame({ children, className }) {
  return (
    <div className={cn("crop-frame", className)}>
      <span className="crop-corner-tr" aria-hidden />
      <span className="crop-corner-bl" aria-hidden />
      {children}
    </div>
  );
}
