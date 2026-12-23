"use client";

import PropTypes from "prop-types";

import EmptyState from "@/shared/components/EmptyState";
import StatusPill from "@/shared/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { getRelativeTime } from "@/shared/utils";
import { providerLabel } from "@/shared/utils/providerLabel";
import { COMPACT_FORMAT, COST_FORMAT, NUMBER_FORMAT, formatDateTime } from "../../components/userFormat";

const tokensOf = (row) => (row.promptTokens || 0) + (row.completionTokens || 0);

function Panel({ title, description, children }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h3 className="text-base font-semibold">{title}</h3>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

Panel.propTypes = { title: PropTypes.string.isRequired, description: PropTypes.string, children: PropTypes.node };

export function ModelUsage({ title, models, periodLabel }) {
  const scrolls = models.length > 12;
  return (
    <Panel title={title} description={periodLabel}>
      {models.length === 0 ? (
        <EmptyState compact title="No requests in this period" description="Pick a longer period to see older usage." />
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
              <TableRow key={`${model.provider}/${model.rawModel}`}>
                <TableCell className="max-w-[11rem] sm:max-w-none">
                  <span className="block truncate font-semibold">{model.rawModel || "Unknown model"}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{providerLabel(model.provider)}</span>
                </TableCell>
                <TableCell numeric>{NUMBER_FORMAT.format(model.requests)}</TableCell>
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

ModelUsage.propTypes = { title: PropTypes.string.isRequired, models: PropTypes.array.isRequired, periodLabel: PropTypes.string };

/** The full, filterable history follows on the page; this is only a first look. */
const RECENT_ROWS = 8;

export function RecentRequests({ title, requests }) {
  return (
    <Panel title={title} description="The latest requests made with this account's keys.">
      {requests.length === 0 ? (
        <EmptyState compact title="No requests in this period" description="Requests appear here as soon as they finish." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Status</TableHead>
              <TableHead numeric className="max-sm:hidden">Tokens</TableHead>
              <TableHead className="text-right">When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.slice(0, RECENT_ROWS).map((request, index) => (
              <TableRow key={`${request.timestamp}-${index}`}>
                <TableCell className="max-w-[9rem] sm:max-w-none">
                  <span className="block truncate font-semibold">{request.model}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{providerLabel(request.provider)}</span>
                </TableCell>
                <TableCell><StatusPill status={request.status} /></TableCell>
                <TableCell numeric className="max-sm:hidden">{NUMBER_FORMAT.format(tokensOf(request))}</TableCell>
                <TableCell className="whitespace-nowrap text-right" title={formatDateTime(request.timestamp)}>{getRelativeTime(request.timestamp)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}

RecentRequests.propTypes = { title: PropTypes.string.isRequired, requests: PropTypes.array.isRequired };
