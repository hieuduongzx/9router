"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { SegmentedControl } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { getCurrentLocale, onLocaleChange } from "@/i18n/runtime";
import { notify } from "@/store/notificationStore";
import HeadroomSettings, { HeadroomStatusBadge } from "./HeadroomSettings";
import PromptPresets from "./PromptPresets";
import SaverRow, { Disclosure, SaverSection } from "./SaverRow";
import { CAVEMAN_LEVELS, PONYTAIL_LEVELS, WENYAN_LOCALES } from "./levels";
import { DEFAULT_HEADROOM_URL, useHeadroomStatus } from "./useHeadroomStatus";

const NO_PRESETS = { active: "", presets: [] };

const FACTS = {
  rtk: [
    { term: "What it changes", text: "Only results that tools such as git, grep, ls and test runners send back to the model. Your own messages are left alone." },
    { term: "Risk", text: "Low. Repeated and very long parts are cut, so the model may have to read a file again. Failed tool results are never shortened." },
  ],
  headroom: [
    { term: "What it changes", text: "The conversation passes through a separate service that shortens it before it goes to the provider." },
    { term: "Risk", text: "Details can be lost, and each request waits for the service first. If the service is down or slow, the request is sent unchanged." },
  ],
  caveman: [
    { term: "What it changes", text: "Adds an instruction that asks the model to answer in fewer words." },
    { term: "Risk", text: "Replies are blunt and can skip explanations. The instruction itself adds a few tokens to each request." },
  ],
  ponytail: [
    { term: "What it changes", text: "Adds an instruction that asks the model to write the smallest solution that works." },
    { term: "Risk", text: "It may leave out things you wanted but did not ask for. Meant for coding." },
  ],
  rea: [
    { term: "What it changes", text: "Replaces the security policy paragraphs that coding tools put in their instructions with guidance for reverse engineering. Requests without such paragraphs get the guidance added." },
    { term: "Risk", text: "It does not save tokens, and it changes how the model judges security work. Turn it on only for software you are authorized to analyze. Providers still apply their own rules." },
  ],
};

function LevelPicker({ levels, value, onChange, label }) {
  const current = levels.find((level) => level.id === value);
  return (
    <div>
      <SegmentedControl
        ariaLabel={label}
        options={levels.map((level) => ({ value: level.id, label: level.label }))}
        value={value}
        onChange={onChange}
      />
      {current ? <p className="mt-2 text-[13px] text-muted-foreground">{current.hint}</p> : null}
    </div>
  );
}

export default function TokenSaverClient() {
  const shellPath = useShellPath();
  const { account } = useAuthStatus();
  const isAdmin = account?.role === "admin";
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [locale, setLocale] = useState("en");
  const headroom = useHeadroomStatus(isAdmin || Boolean(settings?.headroomEnabled));

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const res = await fetch("/api/token-saver", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Your settings could not be loaded");
      setSettings(data);
    } catch (error) {
      setLoadError(error.message);
    }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  useEffect(() => {
    const sync = () => setLocale(getCurrentLocale());
    queueMicrotask(sync);
    return onLocaleChange(sync);
  }, []);

  const save = useCallback(async (patch) => {
    const res = await fetch("/api/token-saver", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "The setting was not saved");
    const saved = Object.fromEntries(Object.keys(patch).map((key) => [key, data[key] ?? patch[key]]));
    setSettings((current) => ({ ...current, ...saved }));
  }, []);

  const update = useCallback(async (patch) => {
    const before = settings;
    setSettings((current) => ({ ...current, ...patch }));
    try {
      await save(patch);
      return true;
    } catch (error) {
      const undo = Object.fromEntries(Object.keys(patch).map((key) => [key, before?.[key]]));
      setSettings((current) => ({ ...current, ...undo }));
      notify.error(error.message);
      return false;
    }
  }, [settings, save]);

  const allowWenyan = WENYAN_LOCALES.includes(locale);
  const cavemanLevel = settings?.cavemanLevel || "full";
  const cavemanLevels = allowWenyan ? CAVEMAN_LEVELS : CAVEMAN_LEVELS.filter((level) => !level.wenyan);

  // Classical Chinese levels exist only in the Chinese interface; elsewhere fall back to Ultra.
  useEffect(() => {
    if (!settings || getCurrentLocale() !== locale || allowWenyan) return;
    if (CAVEMAN_LEVELS.find((level) => level.id === cavemanLevel)?.wenyan) {
      queueMicrotask(() => update({ cavemanLevel: "ultra" }));
    }
  }, [settings, locale, allowWenyan, cavemanLevel, update]);

  if (loadError && !settings) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button type="button" variant="outline" onClick={load}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  }

  const loading = !settings;
  const headroomUrl = settings?.headroomUrl || DEFAULT_HEADROOM_URL;

  const headroomSettings = (
    <HeadroomSettings
      url={headroomUrl}
      onSaveUrl={(next) => update({ headroomUrl: next })}
      status={headroom.status}
      refresh={headroom.refresh}
      isAdmin={isAdmin}
    />
  );

  return (
    <div className="flex min-w-0 max-w-3xl flex-col gap-10">
      <SaverSection title="Send less" description="Shortens what goes to the model. These switches apply to requests from your account only.">
        <SaverRow
          id="rtk"
          name="Shorten tool output"
          summary="Trims long command output, logs and file listings before the model reads them. A safe default for coding tools."
          checked={settings ? settings.rtkEnabled !== false : true}
          onChange={(value) => update({ rtkEnabled: value })}
          loading={loading}
          facts={FACTS.rtk}
          href="https://github.com/rtk-ai/rtk"
          linkLabel="RTK on GitHub"
        />
        <SaverRow
          name="Shorten the conversation"
          summary="Compresses earlier messages with Headroom, a separate service. Useful for long sessions."
          status={isAdmin || settings?.headroomEnabled ? <HeadroomStatusBadge status={headroom.status} /> : null}
          checked={Boolean(settings?.headroomEnabled)}
          onChange={(value) => update({ headroomEnabled: value })}
          loading={loading}
          facts={FACTS.headroom}
          href="https://github.com/chopratejas/headroom"
          linkLabel="Headroom on GitHub"
        >
          {settings?.headroomEnabled ? headroomSettings : null}
          {settings && !settings.headroomEnabled && isAdmin ? (
            <Disclosure label="Set up the service">{headroomSettings}</Disclosure>
          ) : null}
        </SaverRow>
        {isAdmin ? (
          <Link href={shellPath("/dashboard/pxpipe")} className="group flex items-center justify-between gap-6 py-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <span className="min-w-0">
              <span className="block text-sm font-semibold group-hover:underline group-hover:underline-offset-4">Send long prompts as images</span>
              <span className="mt-1 block max-w-[65ch] text-[13px] text-muted-foreground">PXPIPE has its own page with settings and measured results.</span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        ) : null}
      </SaverSection>

      <SaverSection title="Get shorter replies" description="Asks the model to write less. Output tokens usually cost more than input tokens.">
        <SaverRow
          name="Brief answers"
          summary="The model answers in as few words as it can."
          checked={Boolean(settings?.cavemanEnabled)}
          onChange={(value) => update({ cavemanEnabled: value })}
          loading={loading}
          facts={FACTS.caveman}
          href="https://github.com/JuliusBrussee/caveman"
          linkLabel="Caveman on GitHub"
        >
          {settings?.cavemanEnabled ? (
            <LevelPicker label="Answer length" levels={cavemanLevels} value={cavemanLevel} onChange={(level) => update({ cavemanLevel: level })} />
          ) : null}
        </SaverRow>
        <SaverRow
          name="Minimal code"
          summary="The model writes the least code that does the job."
          checked={Boolean(settings?.ponytailEnabled)}
          onChange={(value) => update({ ponytailEnabled: value })}
          loading={loading}
          facts={FACTS.ponytail}
          href="https://github.com/DietrichGebert/ponytail"
          linkLabel="Ponytail on GitHub"
        >
          {settings?.ponytailEnabled ? (
            <LevelPicker label="How strict" levels={PONYTAIL_LEVELS} value={settings.ponytailLevel || "full"} onChange={(level) => update({ ponytailLevel: level })} />
          ) : null}
        </SaverRow>
      </SaverSection>

      <SaverSection title="Change the instructions" description="These do not save tokens by themselves.">
        <PromptPresets
          enabled={Boolean(settings?.customPromptEnabled)}
          config={settings?.customPromptConfig || NO_PRESETS}
          loading={loading}
          save={save}
        />
        <SaverRow
          name="Reverse engineering guidance"
          summary="For authorized security analysis. Replaces the security policy text that coding tools add."
          checked={Boolean(settings?.reaAllowEnabled)}
          onChange={(value) => update({ reaAllowEnabled: value })}
          loading={loading}
          facts={FACTS.rea}
          href="https://github.com/morluto/rea"
          linkLabel="REA on GitHub"
        />
      </SaverSection>
    </div>
  );
}
