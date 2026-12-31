"use client";

import { useRef, useState } from "react";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import Panel from "@/shared/components/Panel";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { providerLabel } from "@/shared/utils/providerLabel";
import RankedList, { toFigures } from "./RankedList";
import UsageDrilldown from "./UsageDrilldown";
import { METRICS } from "./overviewFormat";

function buildLists(stats) {
  return [
    {
      title: "Accounts",
      href: "/admin/users",
      linkLabel: "All accounts",
      rows: Object.values(stats?.byUser || {}).map((user) => {
        const name = user.username || "Unknown";
        return {
          ...toFigures(user),
          key: user.userId,
          name,
          // The two buckets without an account have names of our own, so they are translated.
          generic: user.userId.startsWith("__"),
          entity: { type: "user", id: user.userId, name },
        };
      }),
    },
    {
      title: "Models",
      href: "/admin/models",
      linkLabel: "All models",
      rows: Object.values(stats?.byModel || {}).map((model) => {
        const name = model.rawModel || "Unknown";
        const provider = model.providerId || "";
        const note = model.provider ? providerLabel(model.provider) : "";
        return {
          ...toFigures(model),
          key: `${provider}|${model.rawModel}`,
          name,
          generic: !model.rawModel,
          note,
          entity: { type: "model", id: model.rawModel || "", provider, name },
        };
      }),
    },
    {
      title: "Providers",
      href: "/admin/providers",
      linkLabel: "All providers",
      rows: Object.values(stats?.byProvider || {}).map((provider) => {
        // Requests that failed before a provider was chosen are grouped under "null".
        const id = provider.providerId === "null" ? "" : provider.providerId;
        const name = id ? providerLabel(provider.provider || id) : "Unknown provider";
        return { ...toFigures(provider), key: id, name, generic: !id, entity: { type: "provider", id, name } };
      }),
    },
  ];
}

export default function TopLists({ stats, period, periodLabel }) {
  const [metric, setMetric] = useState("cost");
  const [opened, setOpened] = useState(null);
  const rowRef = useRef(null);

  const open = (entity, row) => {
    rowRef.current = row;
    setOpened((last) => ({ entity, period, metric, isOpen: true, visit: (last?.visit || 0) + 1 }));
  };

  return (
    <section aria-labelledby="top" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="top" className="text-sm font-semibold">Who and what uses it most</h2>
          <p className="text-sm text-muted-foreground"><span>{periodLabel}</span>. <span>Select a row for its statistics.</span></p>
        </div>
        <SegmentedControl ariaLabel="Rank by" options={METRICS} value={metric} onChange={setMetric} />
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-3">
        {buildLists(stats).map(({ title, href, linkLabel, rows }) => (
          <Panel key={title} title={title} href={href} linkLabel={linkLabel}>
            {rows.some((row) => row.requests > 0)
              ? <div className="px-2 pb-2"><RankedList rows={rows} metric={metric} onOpen={open} /></div>
              : <EmptyState compact title="No requests in this period" />}
          </Panel>
        ))}
      </div>
      {opened ? (
        <UsageDrilldown
          key={opened.visit}
          isOpen={opened.isOpen}
          entity={opened.entity}
          initialPeriod={opened.period}
          initialMetric={opened.metric}
          returnFocusTo={rowRef}
          onClose={() => setOpened((last) => ({ ...last, isOpen: false }))}
        />
      ) : null}
    </section>
  );
}

TopLists.propTypes = { stats: PropTypes.object, period: PropTypes.string.isRequired, periodLabel: PropTypes.string.isRequired };
