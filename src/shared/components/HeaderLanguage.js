"use client";

import { useState, useSyncExternalStore } from "react";
import { LOCALE_COOKIE, normalizeLocale } from "@/i18n/config";
import { LOCALE_FLAGS } from "@/shared/constants/locales";
import LanguageSwitcher from "./LanguageSwitcher";

function getLocaleFromCookie() {
  if (typeof document === "undefined") return "en";
  const cookie = document.cookie
    .split(";")
    .find((c) => c.trim().startsWith(`${LOCALE_COOKIE}=`));
  const value = cookie ? decodeURIComponent(cookie.split("=")[1]) : "en";
  return normalizeLocale(value);
}

const subscribeNoop = () => () => {};
const getServerLocale = () => "en";

export default function HeaderLanguage() {
  const [open, setOpen] = useState(false);
  // The cookie is the source of truth; read it without a setState-in-effect.
  // `picked` reflects a choice made in this session before the next read.
  const cookieLocale = useSyncExternalStore(subscribeNoop, getLocaleFromCookie, getServerLocale);
  const [picked, setPicked] = useState(null);
  const locale = picked || cookieLocale;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        type="button"
        className="flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        title="Language"
        aria-label="Language"
        data-i18n-skip="true"
      >
        <span className="text-base leading-none">{LOCALE_FLAGS[locale] || "🌐"}</span>
      </button>


      <LanguageSwitcher
        hideTrigger
        isOpen={open}
        onClose={(next) => {
          setOpen(false);
          if (next) setPicked(next);
        }}
      />
    </>
  );
}
