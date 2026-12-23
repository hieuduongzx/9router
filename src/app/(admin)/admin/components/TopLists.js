"use client";

import { useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { providerLabel } from "@/shared/utils/providerLabel";
import { METRICS, METRIC_BY_VALUE, formatPercent } from "./overviewFormat";

const ROWS = 8;
/** Buckets for requests without an account; they have no page to open. */
const NO_ACCOUNT = new Set(["__local__", "__unassigned__"]);

function toRow(source, extra) {
  return {
    requests: Number(source.requests) || 0,
    tokens: (Number(source.promptTokens) || 0) + (Number(source.completionTokens) || 0),
    cost: Number(source.cost) || 0,
    ...extra,
  };
}

function summaryOf(row, metric) {
  const parts = METRICS.filter((item) => item.value !== metric).map((item) => {
    const text = item.format(row[item.value]);
    if (item.value === "cost") return text;
    return `${text} ${row[item.value] === 1 ? item.value.slice(0, -1) : item.value}`;
  });
  return [row.note, ...parts].filter(Boolean).join(", ");
}

const activityHref = (filters) => `/admin/activity?${new URLSearchParams({ tab: "requests", ...filters })}`;

function buildLists(stats, period) {
  return [
    {
      title: "Accounts",
      href: "/admin/users",
      linkLabel: "All accounts",
      rows: Object.values(stats?.byUser || {}).map((user) =>
        toRow(user, {
          id: user.userId || user.username,
          name: user.username || "Unknown",
          href: user.userId && !NO_ACCOUNT.has(user.userId) ? `/admin/users/${user.userId}` : "",
        })),
    },
    {
      title: "Models",
      href: "/admin/models",
      linkLabel: "All models",
      rows: Object.values(stats?.byModel || {}).map((model) =>
        toRow(model, {
          id: `${model.rawModel}|${model.provider}`,
          name: model.rawModel || "Unknown",
          note: model.provider ? providerLabel(model.provider) : "",
          href: model.rawModel ? activityHref({ model: model.rawModel, period }) : "",
        })),
    },
    {
      title: "Providers",
      href: "/admin/providers",
      linkLabel: "All providers",
      rows: Object.values(stats?.byProvider || {}).map((provider) =>
        toRow(provider, {
          id: provider.providerId || provider.provider,
          name: providerLabel(provider.provider || provider.providerId),
          href: provider.providerId ? `/admin/providers/${encodeURIComponent(provider.providerId)}` : "",
        })),
    },
  ];
}

function TopList({ title, href, linkLabel, rows, metric }) {
  const used = rows.filter((row) => row.requests > 0).sort((a, b) => b[metric] - a[metric] || b.requests - a.requests);
  const total = used.reduce((sum, row) => sum + row[metric], 0);

  return (
    <section className="flex min-w-0 flex-col">
      <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
        <h3 className="text-base font-semibold">{title}</h3>
        <Link href={href} className="rounded-sm py-1.5 text-sm text-muted-foreground underline decoration-border underline-offset-4 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">{linkLabel}</Link>
      </div>
      {used.length === 0 ? (
        <EmptyState compact title="No requests in this period" />
      ) : (
        <ol className="divide-y divide-border">
          {used.slice(0, ROWS).map((row) => {
            const share = total > 0 ? (row[metric] / total) * 100 : 0;
            return (
              <li key={row.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  {row.href ? (
                    <Link href={row.href} title={row.name} className="min-w-0 truncate rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60">{row.name}</Link>
                  ) : (
                    <span className="min-w-0 truncate font-semibold" title={row.name}>{row.name}</span>
                  )}
                  <span className="shrink-0 font-semibold tabular-nums">{METRIC_BY_VALUE[metric].format(row[metric])}</span>
                </div>
                <div aria-hidden className="my-2 h-1 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-foreground" style={{ width: `${share}%` }} />
                </div>
                <div className="flex justify-between gap-3 text-[13px] text-muted-foreground">
                  <span className="min-w-0 truncate">
                    {summaryOf(row, metric)}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatPercent(share)}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {used.length > ROWS ? <p className="pt-2 text-[13px] text-muted-foreground">{`${used.length - ROWS} more had requests in this period`}</p> : null}
    </section>
  );
}

TopList.propTypes = { title: PropTypes.string, href: PropTypes.string, linkLabel: PropTypes.string, rows: PropTypes.array, metric: PropTypes.string };

export default function TopLists({ stats, period, periodLabel }) {
  const [metric, setMetric] = useState("cost");
  return (
    <section aria-labelledby="top" className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="top" className="text-lg font-semibold">Who and what uses it most</h2>
          <p className="text-sm text-muted-foreground">{periodLabel}</p>
        </div>
        <SegmentedControl ariaLabel="Rank by" options={METRICS} value={metric} onChange={setMetric} size="lg" />
      </div>
      <div className="grid min-w-0 gap-x-10 gap-y-8 lg:grid-cols-3">
        {buildLists(stats, period).map((list) => <TopList key={list.title} {...list} metric={metric} />)}
      </div>
    </section>
  );
}

TopLists.propTypes = { stats: PropTypes.object, period: PropTypes.string.isRequired, periodLabel: PropTypes.string.isRequired };
