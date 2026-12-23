"use client";

import { useSyncExternalStore, useState } from "react";
import PropTypes from "prop-types";
import { Check } from "lucide-react";

import { DEFAULT_LOCALE, LOCALES } from "@/i18n/config";
import { getPreferredLocale, savePreferredLocale } from "@/i18n/preference";
import { reloadTranslations } from "@/i18n/runtime";
import { LOCALE_NAMES } from "@/shared/constants/locales";
import { cn } from "@/shared/utils/cn";
import { notify } from "@/store/notificationStore";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

const noop = () => () => {};

/** Language picker. Controlled by its opener; `onClose` receives the active locale. */
export default function LanguageSwitcher({ isOpen = false, onClose }) {
  const stored = useSyncExternalStore(noop, getPreferredLocale, () => DEFAULT_LOCALE);
  const [picked, setPicked] = useState(null);
  const [pending, setPending] = useState(null);
  const locale = picked || stored;

  const choose = async (next) => {
    if (pending) return;
    if (next === locale) {
      onClose?.(locale);
      return;
    }
    setPending(next);
    try {
      await savePreferredLocale(next);
      await reloadTranslations();
      setPicked(next);
      onClose?.(next);
    } catch {
      notify.error("Could not change the language. Try again.");
    } finally {
      setPending(null);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose?.(locale)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl" data-i18n-skip="true">
        <DialogHeader className="text-left">
          <DialogTitle>Language</DialogTitle>
          <DialogDescription>Applies to this browser.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {LOCALES.map((item) => {
            const active = item === locale;
            return (
              <button
                key={item}
                type="button"
                lang={item}
                aria-pressed={active}
                disabled={Boolean(pending)}
                onClick={() => choose(item)}
                className={cn(
                  "flex h-10 items-center justify-between gap-2 rounded-md px-3 text-left text-sm outline-none transition-colors",
                  "focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:opacity-60",
                  active ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-accent",
                )}
              >
                <span className="truncate">{LOCALE_NAMES[item] || item}</span>
                {active ? <Check aria-hidden className="size-4 shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

LanguageSwitcher.propTypes = { isOpen: PropTypes.bool, onClose: PropTypes.func };
