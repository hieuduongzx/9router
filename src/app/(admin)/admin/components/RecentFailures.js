"use client";

import { useRef } from "react";
import Link from "next/link";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import Panel from "@/shared/components/Panel";
import RequestDetailDrawer, { useRequestDetailDrawer } from "@/shared/components/RequestDetailDrawer";
import StatusPill from "@/shared/components/StatusPill";
import { Button } from "@/shared/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { getRelativeTime } from "@/shared/utils";
import { formatExact } from "./overviewFormat";

const ROWS = 8;

/** The latest failed and rate-limited requests, or why there is nothing to list. */
export default function RecentFailures({ failures, byStatus, period, periodLabel }) {
  const { closeDetail, detailError, isDrawerOpen, loadingDetailId, selectedDetail, viewDetail } = useRequestDetailDrawer();
  const rowRef = useRef(null);
  const close = () => {
    closeDetail();
    // The drawer has no trigger of its own to return focus to.
    setTimeout(() => rowRef.current?.focus({ preventScroll: true }), 0);
  };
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
    <Panel title="Recent failures" href={`/admin/activity?tab=requests&status=error&period=${period}`} linkLabel="Open in activity">
      <p className="px-4 pb-3 text-sm text-muted-foreground"><span>{`${formatExact(failed)} failed and ${formatExact(limited)} rate limited`}</span>. <span>{periodLabel}</span></p>
        {detailError ? <p role="alert" className="px-4 pb-3 text-sm text-destructive">{detailError}</p> : null}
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
                <TableRow key={log.detailId || `${log.timestamp}-${index}`} className="relative">
                  <TableCell className="max-w-[9rem] sm:max-w-[22rem]">
                    {log.detailId ? (
                      // Stretched over the row, so the whole of it opens the request.
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-busy={loadingDetailId === log.detailId}
                        title={log.model}
                        onClick={(event) => {
                          rowRef.current = event.currentTarget;
                          viewDetail(log);
                        }}
                        className="block max-w-full truncate rounded-sm text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:rounded-sm focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-ring/60"
                      >
                        {log.model}
                      </button>
                    ) : <span className="block truncate font-semibold" title={log.model}>{log.model}</span>}
                    <span className="block truncate text-sm text-muted-foreground">{log.providerName || log.provider}</span>
                  </TableCell>
                  <TableCell><StatusPill status={log.status} /></TableCell>
                  <TableCell className="max-w-[14rem] max-sm:hidden">
                    <span className="block truncate">{log.username}</span>
                    {log.apiKeyName ? <span className="block truncate text-sm text-muted-foreground">{log.apiKeyName}</span> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right" title={new Date(log.timestamp).toLocaleString("en")}>{getRelativeTime(log.timestamp)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      <RequestDetailDrawer isOpen={isDrawerOpen} onClose={close} detail={selectedDetail} />
    </Panel>
  );
}

RecentFailures.propTypes = { failures: PropTypes.array, byStatus: PropTypes.object, period: PropTypes.string.isRequired, periodLabel: PropTypes.string.isRequired };
