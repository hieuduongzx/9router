"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ChevronRight, CircleCheck } from "lucide-react";
import ProviderIcon from "@/shared/components/ProviderIcon";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { formatAgo, formatCount } from "@/shared/components/usageFormat";
import { useShellPath } from "@/shared/hooks/useShellPath";
import { cn } from "@/shared/utils/cn";
import { failureClusters, requestsHref } from "./activityData";

const VISIBLE_ROWS = 5;
const GROUPS = [
  { value: "model", label: "By model" },
  { value: "account", label: "By account" },
];
function Row({ href, icon, title, detail, detailTitle, aside }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-w-0 items-center gap-3 px-5 py-3 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60 sm:px-6"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium" title={title}>{title}</span>
          {detail ? <span className="block truncate text-sm text-muted-foreground" title={detailTitle || detail}>{detail}</span> : null}
        </span>
        <span className="shrink-0 text-right text-sm">{aside}</span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

Row.propTypes = {
  href: PropTypes.string.isRequired,
  icon: PropTypes.node,
  title: PropTypes.string,
  detail: PropTypes.string,
  detailTitle: PropTypes.string,
  aside: PropTypes.node,
};

/** What an operator opens this page for: which provider accounts are down, and whose requests fail. */
export default function FailuresCard({ data, accounts }) {
  const shellPath = useShellPath();
  const [groupBy, setGroupBy] = useState("model");
  const byStatus = data.stats.byStatus || {};
  const failed = (byStatus.error || 0) + (byStatus.rate_limited || 0);
  const down = accounts.filter((account) => account.state === "failing");
  const clusters = useMemo(() => failureClusters(data.failures, groupBy, data.system.users), [data, groupBy]);
  const visible = clusters.slice(0, VISIBLE_ROWS);
  const largest = visible[0]?.count || 0;

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <h2 className="px-5 pb-4 pt-5 text-base font-semibold sm:px-6">What is failing</h2>
      {down.length ? (
        <section className="border-t border-border" aria-labelledby="failing-accounts">
          <h3 id="failing-accounts" className="px-5 pb-1 pt-4 text-sm font-medium text-muted-foreground sm:px-6">Provider accounts</h3>
          <ul className="divide-y divide-border">
            {down.map((account) => (
              <Row
                key={account.id}
                href={shellPath(`/dashboard/providers/${account.providerId}`)}
                icon={<ProviderIcon providerId={account.providerId} alt="" size={24} className="size-6 shrink-0 rounded-sm object-contain" fallbackText={account.providerName.slice(0, 2).toUpperCase()} />}
                title={account.name}
                detail={account.lastError || account.providerName}
                aside={<span className="font-medium text-destructive">Failing</span>}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {clusters.length ? (
        <section className="border-t border-border" aria-labelledby="failing-requests">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-2 pt-4 sm:px-6">
            <h3 id="failing-requests" className="text-sm font-medium text-muted-foreground">Requests</h3>
            <SegmentedControl size="sm" ariaLabel="Group failures" options={GROUPS} value={groupBy} onChange={setGroupBy} />
          </div>
          <ul className="divide-y divide-border">
            {visible.map((cluster) => (
              <Row
                key={cluster.key}
                href={requestsHref(data.period, cluster.params)}
                title={cluster.title}
                detail={cluster.detail}
                aside={(
                  <span className="flex items-center gap-4">
                    <span className="text-muted-foreground max-sm:hidden">{formatAgo(cluster.last)}</span>
                    <span className="flex items-center gap-2">
                      <span aria-hidden className={cn("size-2 rounded-full", cluster.rateLimited ? "bg-chart-limit" : "bg-chart-error")} />
                      <span>{cluster.rateLimited ? "Rate limited" : "Failed"}</span>
                    </span>
                    <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary max-sm:hidden">
                      <span className={cn("block h-full rounded-full", cluster.rateLimited ? "bg-chart-limit" : "bg-chart-error")} style={{ width: `${(cluster.count / largest) * 100}%` }} />
                    </span>
                    <span className="min-w-6 font-semibold">{formatCount(cluster.count)}</span>
                  </span>
                )}
              />
            ))}
          </ul>
          {data.failureTotal > data.failures.length ? (
            <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground sm:px-6">Ranked from the latest failures, up to 100 of each kind.</p>
          ) : null}
        </section>
      ) : null}

      {!clusters.length && failed ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border px-5 py-4 text-sm sm:px-6">
          <p className="min-w-0 flex-1 basis-64 text-pretty text-muted-foreground">
            <span className="font-medium text-foreground">{formatCount(failed)}</span>{" "}
            <span>requests did not succeed, but their details were not kept. Record request details to see which model and account they came from.</span>
          </p>
          <Button asChild variant="outline" size="sm"><Link href={shellPath("/dashboard/settings?section=data")}>Open settings</Link></Button>
        </div>
      ) : !clusters.length && !down.length ? (
        <p className="flex items-center gap-2 border-t border-border px-5 py-5 text-sm sm:px-6">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
          <span>No provider account is failing, and no request failed in this period.</span>
        </p>
      ) : null}
    </Card>
  );
}

FailuresCard.propTypes = { data: PropTypes.object.isRequired, accounts: PropTypes.array.isRequired };
