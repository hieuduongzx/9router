"use client";

import { useId, useState } from "react";
import PropTypes from "prop-types";
import { Toggle } from "@/shared/components";
import { Input } from "@/shared/components/ui/input";

export function SettingRow({ title, description, htmlFor, children }) {
  const Title = htmlFor ? "label" : "p";
  return (
    <div className="flex items-center justify-between gap-6 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <Title {...(htmlFor ? { htmlFor } : {})} className="text-sm font-medium">{title}</Title>
        {description ? <p className="mt-0.5 max-w-[60ch] text-[13px] text-muted-foreground">{description}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

SettingRow.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.node,
  htmlFor: PropTypes.string,
  children: PropTypes.node,
};

/** How the gateway picks between this provider's connections. */
export default function RoutingSettings({ provider }) {
  const { settings, saveStrategy } = provider;
  const { strategy, globalStrategy, globalStickyLimit } = settings;
  const inheritsRoundRobin = globalStrategy === "round-robin";
  const roundRobin = (strategy.fallbackStrategy || globalStrategy) === "round-robin";
  const savedLimit = String(strategy.stickyRoundRobinLimit ?? globalStickyLimit);
  const [draft, setDraft] = useState(null);
  const limitId = useId();

  const toggleRoundRobin = (on) => saveStrategy(on
    ? { fallbackStrategy: "round-robin", stickyRoundRobinLimit: strategy.stickyRoundRobinLimit ?? 1 }
    // Turning it off has to say so when round robin is the default for every provider.
    : { fallbackStrategy: inheritsRoundRobin ? "fill-first" : undefined, stickyRoundRobinLimit: undefined });

  const commitLimit = () => {
    const limit = Number.parseInt(draft, 10);
    setDraft(null);
    if (limit >= 1 && String(limit) !== savedLimit) {
      saveStrategy({ fallbackStrategy: "round-robin", stickyRoundRobinLimit: limit });
    }
  };

  return (
    <div className="divide-y">
      <SettingRow title="Take turns between connections" description="Off: the first connection takes every request until it fails. On: requests go round all of them.">
        <Toggle checked={roundRobin} onChange={toggleRoundRobin} ariaLabel="Take turns between connections" />
      </SettingRow>
      {roundRobin ? (
        <SettingRow title="Requests before moving on" description="How many requests in a row one connection takes." htmlFor={limitId}>
          <Input
            id={limitId}
            type="number"
            min="1"
            className="w-20 text-right tabular-nums"
            value={draft ?? savedLimit}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => { if (draft !== null) commitLimit(); }}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
          />
        </SettingRow>
      ) : null}
      <SettingRow title="Move to the back when out of quota" description="A connection that hits its quota goes to the end of the order.">
        <Toggle
          checked={strategy.autoSwitchOnQuota === true}
          onChange={(on) => saveStrategy({ autoSwitchOnQuota: on || undefined })}
          ariaLabel="Move to the back when out of quota"
        />
      </SettingRow>
    </div>
  );
}

RoutingSettings.propTypes = {
  /** Result of useProviderConnections */
  provider: PropTypes.object.isRequired,
};
