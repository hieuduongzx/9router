"use client";

import { useState, useSyncExternalStore } from "react";

import { getPreferredLocale } from "@/i18n/preference";
import LanguageSwitcher from "@/shared/components/LanguageSwitcher";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { LOCALE_NAMES } from "@/shared/constants/locales";
import { useTheme } from "@/shared/hooks/useTheme";
import { notify } from "@/store/notificationStore";
import { SettingGroup, SettingRow } from "./SettingRow";

const THEMES = [
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
  { value: "system", label: "System", icon: "contrast" },
];
const noop = () => () => {};

export default function GeneralSection({ settings }) {
  const { theme, setTheme } = useTheme();
  const stored = useSyncExternalStore(noop, getPreferredLocale, () => "en");
  const [picked, setPicked] = useState("");
  const [languageOpen, setLanguageOpen] = useState(false);
  const locale = picked || stored;

  const signOut = async () => {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.assign("/login");
    } catch {
      notify.error("Could not sign out. Try again.");
    }
  };

  return (
    <>
      <SettingGroup>
        <SettingRow title="Theme" description="System follows your device." stack>
          <SegmentedControl ariaLabel="Theme" options={THEMES} value={theme} onChange={setTheme} />
        </SettingRow>
        <SettingRow title="Language" description="Applies to this browser.">
          <Button variant="outline" onClick={() => setLanguageOpen(true)}>
            <span data-i18n-skip="true">{LOCALE_NAMES[locale] || locale}</span>
          </Button>
        </SettingRow>
        <SettingRow
          title="Sign out"
          description={settings.currentUser ? <>Signed in as <span className="font-medium text-foreground">{settings.currentUser.username}</span></> : "Ends the session in this browser."}
        >
          <Button variant="outline" onClick={signOut}>Sign out</Button>
        </SettingRow>
      </SettingGroup>
      <LanguageSwitcher
        isOpen={languageOpen}
        onClose={(next) => {
          setLanguageOpen(false);
          if (next) setPicked(next);
        }}
      />
    </>
  );
}
