"use client";

import { useRef } from "react";

/**
 * Radix returns focus to a dialog's Trigger. Most dialogs here open from state
 * and have none, so closing one would leave a keyboard user at the top of the
 * page. Remembers what had focus on open and gives it back.
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }) {
  const opener = useRef(null);
  return {
    onOpenAutoFocus: (event) => {
      opener.current = document.activeElement;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event) => {
      onCloseAutoFocus?.(event);
      const target = opener.current;
      if (event.defaultPrevented || !target?.isConnected || target === document.body) return;
      event.preventDefault();
      target.focus();
    },
  };
}
