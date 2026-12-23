"use client";

import Link from "next/link";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import StatusPill from "@/shared/components/StatusPill";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { getRelativeTime } from "@/shared/utils";
import { formatExact } from "./overviewFormat";

const ROWS = 8;

/** The latest failed and rate-limited requests, or why there is nothing to list. */
export default function RecentFailures({ failures, byStatus, period, periodLabel }) {
  const failed = Number(byStatus?.error) || 0;
  const limited = Number(byStatus?.rate_limited) || 0;
  const rows = (failures || []).slice(0, ROWS);

  let empty = { title: "No failures in this period", description: "Failed and rate-limited requests are listed here." };
  if (!failures) empty = { title: "Failures could not be loaded", description: "Refresh to try again." };
  else if (failed + limited > 0) {
    // Counts come from usage, rows from request records, which can be off or already pruned.
    empty = {
      title: "No details were kept for these failures",
      description: "Turn on request records in settings to see the model, account and time of each one.",
      action: <Button asChild variant="outline"><Link href="/admin/settings?section=data">Open settings</Link></Button>,
    };
  }

  return (
    <section aria-labelledby="failures" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="failures" className="text-lg font-semibold">Recent failures</h2>
          <p className="text-sm text-muted-foreground">{`${formatExact(failed)} failed and ${formatExact(limited)} rate limited, ${periodLabel.toLowerCase()}`}</p>
        </div>
        <Button asChild variant="outline"><Link href={`/admin/activity?tab=requests&status=error&period=${period}`}>Open in activity</Link></Button>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length === 0 ? (
          <EmptyState compact {...empty} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Model</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="max-sm:hidden">Account</TableHead>
                <TableHead className="text-right">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((log, index) => (
                <TableRow key={log.detailId || `${log.timestamp}-${index}`}>
                  <TableCell className="max-w-[9rem] sm:max-w-[22rem]">
                    <span className="block truncate font-semibold" title={log.model}>{log.model}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">{log.providerName || log.provider}</span>
                  </TableCell>
                  <TableCell><StatusPill status={log.status} /></TableCell>
                  <TableCell className="max-w-[14rem] max-sm:hidden">
                    <span className="block truncate">{log.username}</span>
                    {log.apiKeyName ? <span className="block truncate text-[13px] text-muted-foreground">{log.apiKeyName}</span> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right" title={new Date(log.timestamp).toLocaleString("en")}>{getRelativeTime(log.timestamp)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  );
}

RecentFailures.propTypes = { failures: PropTypes.array, byStatus: PropTypes.object, period: PropTypes.string.isRequired, periodLabel: PropTypes.string.isRequired };
