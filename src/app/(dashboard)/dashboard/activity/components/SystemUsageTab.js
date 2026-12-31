"use client";

import { useMemo } from "react";
import PropTypes from "prop-types";
import RequestActivity from "@/shared/components/RequestActivity";
import StatTile from "@/shared/components/StatTile";
import { formatCompact, formatCount, formatDuration, formatMoney, formatPercent } from "@/shared/components/usageFormat";
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import UsageTrendCard from "@/app/(dashboard)/dashboard/usage/components/UsageTrendCard";
import AccountsCard from "./AccountsCard";
import ActivityState from "./ActivityState";
import { accountRows, requestsHref } from "./activityData";
import FailuresCard from "./FailuresCard";
import GroupedUsageCard from "./GroupedUsageCard";
import ResponseTimesCard from "./ResponseTimesCard";

/** Tiles cut long notes to one line; on a phone these need two. */
const Sub = ({ children }) => <span className="whitespace-normal">{children}</span>;
Sub.propTypes = { children: PropTypes.node };

function Overview({ data, live }) {
  const requests = (params) => requestsHref(data.period, params);
  const { stats, chart } = data;
  const summary = data.system.summary || {};
  const byStatus = stats.byStatus || {};
  const failed = byStatus.error || 0;
  const limited = byStatus.rate_limited || 0;
  const judged = (byStatus.success || 0) + failed + limited;
  const latency = stats.latency?.success || {};
  // The stream knows about requests that started after the totals were read.
  const inFlight = live.connected
    ? live.activeRequests.reduce((sum, item) => sum + (Number(item.count) || 0), 0)
    : summary.activeRequests || 0;
  const accounts = useMemo(() => accountRows(data.connections, stats.byAccount, data.nodeNames), [data, stats]);
  const ranking = useMemo(
    () => Object.values(stats.byModel || {}).sort((a, b) => b.requests - a.requests).map((row) => row.rawModel),
    [stats],
  );
  // promptTokens already includes cache reads, so it is the denominator.
  const cacheShare = formatPercent(summary.cachedTokens || 0, summary.promptTokens || 0);

  return (
    <>
      <div className="tile-grid grid-cols-2 xl:grid-cols-4">
        <StatTile
          tint="green"
          label="Success rate"
          href={requests({ status: failed ? "error" : limited ? "rate_limited" : "" })}
          value={judged ? formatPercent(byStatus.success || 0, judged) : "—"}
          sub={failed || limited ? <Sub><span>{formatCount(failed)}</span>{" "}<span>failed</span>, <span>{formatCount(limited)}</span>{" "}<span>rate limited</span></Sub> : "No failures"}
        />
        <StatTile tint="blue" label="Requests" href={requests({})} value={formatCount(summary.requests)} sub={<><span>{formatCount(inFlight)}</span>{" "}<span>in flight now</span></>} />
        <StatTile
          tint="violet"
          label="Median response"
          value={formatDuration(latency.p50)}
          sub={latency.count ? <Sub><span>Slowest 5% take over</span>{" "}<span>{formatDuration(latency.p95)}</span></Sub> : "No timed requests"}
        />
        <StatTile
          tint="orange"
          label="Cost"
          value={formatMoney(summary.cost)}
          sub={<Sub><span>{formatCompact((summary.promptTokens || 0) + (summary.completionTokens || 0))}</span>{" "}<span>tokens</span>, <span>{cacheShare}</span>{" "}<span>of input cached</span></Sub>}
        />
      </div>
      <RequestActivity stats={stats} system period={data.period} periodLabel={getUsagePeriodLabel(data.period)} />
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <FailuresCard data={data} accounts={accounts} />
        <ResponseTimesCard rows={stats.latency?.byModel} period={data.period} />
      </div>
      <UsageTrendCard points={chart.points} series={chart.series} ranking={ranking} />
      <GroupedUsageCard stats={stats} period={data.period} />
      <AccountsCard users={data.system.users || []} period={data.period} />
    </>
  );
}

Overview.propTypes = { data: PropTypes.object.isRequired, live: PropTypes.object.isRequired };

export default function SystemUsageTab({ activity, live }) {
  return (
    <ActivityState activity={activity}>
      {activity.data ? <Overview data={activity.data} live={live} /> : null}
    </ActivityState>
  );
}

SystemUsageTab.propTypes = { activity: PropTypes.object.isRequired, live: PropTypes.object.isRequired };
