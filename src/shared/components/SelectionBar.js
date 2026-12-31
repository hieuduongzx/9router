"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import PropTypes from "prop-types";
import { X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";

const isShown = (element) => element.getClientRects().length > 0;

/**
 * Removing rows takes the bar, and the focus in it, off the page. Puts focus back on the
 * list's select-all checkbox, once any dialog above the list has closed, unless the
 * person has moved on to something else.
 */
function returnFocus(bar, listRef) {
  const blocked = () => [...document.querySelectorAll('[role="dialog"]')].some((dialog) => !dialog.contains(listRef.current));
  const restore = () => {
    const list = listRef.current;
    const active = document.activeElement;
    // Lost focus lands on the page, or on the sheet around the list.
    if (bar.isConnected || !list?.isConnected || (active && !active.contains(list))) return;
    const target = [...list.querySelectorAll("[data-select-all]")].find(isShown)
      || [...list.querySelectorAll("a[href], button:not(:disabled)")].find(isShown);
    target?.focus();
  };
  // A closing dialog first hands focus back to the button that opened it, now gone.
  const settle = () => setTimeout(restore, 50);
  if (!blocked()) {
    settle();
    return;
  }
  const observer = new MutationObserver(() => {
    if (blocked()) return;
    observer.disconnect();
    settle();
  });
  observer.observe(document.body, { childList: true });
}

/**
 * Actions for the selected rows of a list. It floats at the bottom of the screen while the
 * list is in view, within thumb reach, and never moves the rows. Render it after the list
 * in a flex column, only while something is selected.
 *
 * Children are outline buttons; removing gets red text, and solid red is left to the
 * dialog that confirms it. The list marks its select-all checkbox with `data-select-all`.
 */
export default function SelectionBar({ count, total, label, note, listRef, onSelectAll, onClear, children }) {
  const barRef = useRef(null);
  // On phones the user panel has a tab bar at the bottom; the admin panel has none.
  const aboveTabs = !usePathname()?.startsWith("/admin");
  useEffect(() => {
    const bar = barRef.current;
    return () => returnFocus(bar, listRef);
  }, [listRef]);

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={label}
      className={cn(
        "sticky bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 flex max-w-full flex-wrap items-center gap-2 self-center rounded-lg border border-foreground/25 bg-popover p-3 shadow-float duration-200 ease-snappy animate-in fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none max-sm:w-full",
        aboveTabs && "max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      <span role="status" className="shrink-0 whitespace-nowrap rounded-md bg-primary px-2.5 py-1 text-sm font-semibold text-primary-foreground">{`${count} selected`}</span>
      {onSelectAll && count < total ? <Button type="button" variant="ghost" onClick={onSelectAll}>{`Select all ${total}`}</Button> : null}
      <div className="flex flex-wrap items-center gap-2 max-sm:order-1 max-sm:w-full max-sm:[&>*]:flex-1">{children}</div>
      <Button type="button" size="icon" variant="ghost" className="max-sm:ml-auto" onClick={onClear} aria-label="Clear selection" title="Clear selection"><X /></Button>
      {note ? <div className="w-full text-sm text-muted-foreground max-sm:order-2">{note}</div> : null}
    </div>
  );
}

SelectionBar.propTypes = {
  count: PropTypes.number.isRequired,
  /** How many rows `onSelectAll` would select */
  total: PropTypes.number,
  label: PropTypes.string.isRequired,
  note: PropTypes.node,
  /** The element that holds the list */
  listRef: PropTypes.shape({ current: PropTypes.any }).isRequired,
  onSelectAll: PropTypes.func,
  onClear: PropTypes.func.isRequired,
  children: PropTypes.node,
};
