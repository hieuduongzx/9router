"use client";

import { Badge, EmptyState } from "@/shared/components";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatTokens } from "./format";

const REASON_LABELS = {
  applied: "Prompt exceeded threshold",
  below_threshold: "Below size threshold",
  not_profitable: "Would not save tokens",
  below_min_chars: "Below minimum characters",
  below_min_tokens: "Below minimum tokens",
  unsupported_model: "Model not supported",
  unsupported_format: "Not a Claude request",
  timeout: "Timed out",
  transform_error: "Conversion failed",
  passthrough: "Passed through",
  disabled: "Turned off",
  not_installed: "Not installed",
};

function Outcome({ event }) {
  const failed = event.reason === "transform_error" || event.reason === "timeout";
  return (
    <>
      <Badge variant={event.applied ? "success" : failed ? "error" : "default"} dot>
        {event.applied ? "Compressed" : REASON_LABELS[event.reason] || event.reason}
      </Badge>
      {event.detail ? <p className="mt-1 max-w-64 whitespace-normal text-xs text-muted-foreground">{event.detail}</p> : null}
    </>
  );
}

export default function PxpipeHistory({ events }) {
  if (!events.length) {
    return (
      <EmptyState
        className="rounded-xl border"
        title="No requests yet"
        description="Turn PXPIPE on, then send a long request in the Claude format. It shows up here with what it saved."
      />
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Model</TableHead>
            <TableHead>Result</TableHead>
            <TableHead numeric>Before</TableHead>
            <TableHead numeric>After</TableHead>
            <TableHead numeric>Savings</TableHead>
            <TableHead numeric>Took</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.slice(0, 50).map((event, index) => (
            <TableRow key={`${event.ts}-${index}`}>
              <TableCell className="whitespace-nowrap text-muted-foreground">{new Date(event.ts).toLocaleString()}</TableCell>
              <TableCell className="break-all">{event.provider ? `${event.provider}/${event.model}` : event.model || "–"}</TableCell>
              <TableCell><Outcome event={event} /></TableCell>
              <TableCell numeric>{event.applied ? formatTokens(event.tokensBeforeEst) : "–"}</TableCell>
              <TableCell numeric>{event.applied ? formatTokens(event.tokensAfterEst) : "–"}</TableCell>
              <TableCell numeric>{event.applied ? `${formatTokens(event.tokensSavedEst)} (${event.savedPct}%)` : "–"}</TableCell>
              <TableCell numeric>{event.durationMs != null ? `${event.durationMs} ms` : "–"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
