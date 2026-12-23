"use client";

import Link from "next/link";

import { Button } from "@/shared/components/ui/button";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { NumberSetting, RiskNote, SettingGroup, SettingRow, ToggleSetting } from "./SettingRow";

export default function RoutingSection({ settings, change }) {
  const shellPath = useShellPath();
  const publishedOnly = settings.restrictToPublishedModels !== false;
  const rotateConnections = settings.fallbackStrategy === "round-robin";
  const rotateRoutes = settings.comboStrategy === "round-robin";

  return (
    <>
      <SettingGroup title="Models">
        <ToggleSetting
          title="Published models only"
          description="Refuse /v1 requests for any model that isn't turned on in Model Routes."
          checked={publishedOnly}
          onChange={(next) => change({ restrictToPublishedModels: next })}
          note={
            publishedOnly ? null : (
              <RiskNote>Any key can call every model your connections offer, including expensive ones you haven&apos;t set a rate for.</RiskNote>
            )
          }
        />
        <SettingRow title="Model rates" description="What each model costs per million tokens.">
          <Button asChild variant="outline">
            <Link href={shellPath("/dashboard/settings/pricing")}>Open pricing</Link>
          </Button>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Connections of one provider">
        <ToggleSetting
          title="Take turns between connections"
          description="Off: the highest-priority connection gets every request until it fails. On: requests rotate through all of them."
          checked={rotateConnections}
          onChange={(next) => change({ fallbackStrategy: next ? "round-robin" : "fill-first" })}
        />
        {rotateConnections ? (
          <NumberSetting
            title="Requests before switching"
            description="How many requests one connection gets in a row."
            min={1}
            max={10}
            value={Number(settings.stickyRoundRobinLimit) || 3}
            onCommit={(limit) => change({ stickyRoundRobinLimit: limit })}
          />
        ) : null}
      </SettingGroup>

      <SettingGroup title="Models of one route">
        <ToggleSetting
          title="Take turns between models"
          description="Off: a route always starts with its first model. On: it starts with a different one in turn. A route can override this."
          checked={rotateRoutes}
          onChange={(next) => change({ comboStrategy: next ? "round-robin" : "fallback" })}
        />
        {rotateRoutes ? (
          <NumberSetting
            title="Requests before switching models"
            description="How many requests one model gets in a row."
            min={1}
            max={100}
            value={Number(settings.comboStickyRoundRobinLimit) || 1}
            onCommit={(limit) => change({ comboStickyRoundRobinLimit: limit })}
          />
        ) : null}
      </SettingGroup>
    </>
  );
}
