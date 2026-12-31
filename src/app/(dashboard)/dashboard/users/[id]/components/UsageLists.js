"use client";

import Link from "next/link";
import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import StatusPill from "@/shared/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { getRelativeTime } from "@/shared/utils";
import { providerLabel } from "@/shared/utils/providerLabel";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, formatDateTime } from "../../components/userFormat";

const tokensOf = (row) => (row.promptTokens || 0) + (row.completionTokens || 0);

function Panel({ title, description, action, children }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{title}</h3>
          {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

Panel.propTypes = { title: PropTypes.string.isRequired, description: PropTypes.string, action: PropTypes.node, children: PropTypes.node };

/** `hrefFor(model)` opens the requests behind a row; `empty` is the EmptyState for no usage. */
export function ModelUsage({ title, models, periodLabel, hrefFor, empty }) {
  const scrolls = models.length > 12;
  return (
    <Panel title={title} description={periodLabel}>
      {models.length === 0 ? (
        <EmptyState compact {...empty} />
      ) : (
        <Table containerClassName={scrolls ? "max-h-[36rem]" : undefined} stickyHeader={scrolls}>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead numeric>Requests</TableHead>
              <TableHead numeric className="max-sm:hidden">Tokens</TableHead>
              <TableHead numeric>Spend</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {models.map((model) => (
              <TableRow key={`${model.providerId}/${model.rawModel}`}>
                <TableCell className="w-full min-w-32 max-w-0">
                  <span className="block truncate font-semibold">{model.rawModel || "Unknown model"}</span>
                  <span className="block truncate text-sm text-muted-foreground">{providerLabel(model.provider)}</span>
                </TableCell>
                <TableCell numeric>
                  <Link href={hrefFor(model)} title="Open these requests" className="touch-target rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">
                    {NUMBER_FORMAT.format(model.requests)}
                  </Link>
                </TableCell>
                <TableCell numeric className="max-sm:hidden">{COMPACT_FORMAT.format(tokensOf(model))}</TableCell>
                <TableCell numeric>{COST_FORMAT.format(model.cost || 0)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}

ModelUsage.propTypes = { title: PropTypes.string.isRequired, models: PropTypes.array.isRequired, periodLabel: PropTypes.string, hrefFor: PropTypes.func.isRequired, empty: PropTypes.object.isRequired };

/** A first look; the full, filterable history is on the Requests tab. */
const RECENT_ROWS = 7;

export function RecentRequests({ title, requests, action }) {
  return (
    <Panel title={title} description="The latest requests made with this account's keys." action={action}>
      {requests.length === 0 ? (
        <EmptyState compact title="No requests in this period" description="Requests appear here as soon as they finish." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Status</TableHead>
              <TableHead numeric className="@max-[34rem]:hidden">Tokens</TableHead>
              <TableHead className="text-right">When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.slice(0, RECENT_ROWS).map((request, index) => (
              <TableRow key={`${request.timestamp}-${index}`}>
                <TableCell className="w-full min-w-32 max-w-0">
                  <span className="block truncate font-semibold">{request.model}</span>
                  <span className="block truncate text-sm text-muted-foreground">{providerLabel(request.provider)}</span>
                </TableCell>
                <TableCell><StatusPill status={request.status} /></TableCell>
                <TableCell numeric className="@max-[34rem]:hidden">{NUMBER_FORMAT.format(tokensOf(request))}</TableCell>
                <TableCell className="whitespace-nowrap text-right" title={formatDateTime(request.timestamp)}>{getRelativeTime(request.timestamp)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}

RecentRequests.propTypes = { title: PropTypes.string.isRequired, requests: PropTypes.array.isRequired, action: PropTypes.node };
