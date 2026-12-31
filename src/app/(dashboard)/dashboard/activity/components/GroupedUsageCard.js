"use client";

import { Fragment, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { ChevronRight } from "lucide-react";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
  ariaSort,
} from "@/shared/components/ui/table";
import { formatAgo, formatCompact, formatCount, formatMoney, formatPercent } from "@/shared/components/usageFormat";
import { buildUsageGroups } from "@/shared/utils/usageGrouping";
import { cn } from "@/shared/utils/cn";
import { requestsHref } from "./activityData";
import RequestCount from "./RequestCount";
import StatisticsButton from "./StatisticsButton";

const VISIBLE_ROWS = 8;

/**
 * What each grouping reads from the stats payload, and what its expanded rows are called.
 * `filter` turns a row into request filters. The list has no filter for a provider account
 * or an endpoint, so those counts stay plain instead of opening somebody else's requests.
 */
const DIMENSIONS = {
  model: { label: "Model", source: "byModel", keyField: "rawModel", detail: (item) => item.provider, filter: (item) => ({ model: item.rawModel }), itemFilter: (item) => item.providerId && { model: item.rawModel, provider: item.providerId }, itemEntity: (item) => ({ type: "model", id: item.rawModel || "", provider: item.providerId || "", name: item.rawModel || "Unknown" }) },
  account: { label: "Provider account", source: "byAccount", keyField: "accountName", detail: (item) => `${item.rawModel} · ${item.provider}` },
  apiKey: { label: "API key", source: "byApiKey", keyField: "keyName", detail: (item) => `${item.rawModel} · ${item.provider}`, filter: (item) => (item.apiKeyMasked ? item.keyId && { apiKeyId: item.keyId } : { userId: "__local__" }) },
  endpoint: { label: "Endpoint", source: "byEndpoint", keyField: "endpoint", detail: (item) => `${item.rawModel} · ${item.provider}` },
};

const COLUMNS = [
  { field: "requests", label: "Requests", format: formatCount },
  { field: "promptTokens", label: "Input", format: formatCompact, className: "@max-[52rem]:hidden text-muted-foreground" },
  { field: "cachedTokens", label: "Cached", format: formatCompact, className: "@max-[52rem]:hidden text-muted-foreground" },
  { field: "completionTokens", label: "Output", format: formatCompact, className: "@max-[52rem]:hidden text-muted-foreground" },
  { field: "totalTokens", label: "Tokens", format: formatCompact, className: "max-sm:hidden" },
  { field: "cost", label: "Cost", format: formatMoney, className: "font-semibold max-md:pr-5" },
  { field: "lastUsed", label: "Last request", format: formatAgo, className: "max-md:hidden text-muted-foreground" },
];

/** Ranked usage with one grouping at a time; each row opens to show what it is made of. */
export default function GroupedUsageCard({ stats, period }) {
  const [dimension, setDimension] = useState("model");
  const [sort, setSort] = useState({ by: "cost", order: "desc" });
  const [open, setOpen] = useState(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const { source, keyField, detail, label, filter, itemFilter, itemEntity } = DIMENSIONS[dimension];
  const hrefFor = (params) => (params ? requestsHref(period, params) : "");

  const groups = useMemo(
    () => buildUsageGroups(stats?.[source], {}, sort.by === "name" ? keyField : sort.by, sort.order, keyField),
    [stats, source, keyField, sort],
  );
  const totalCost = groups.reduce((sum, group) => sum + group.summary.cost, 0);
  const visible = showAll ? groups : groups.slice(0, VISIBLE_ROWS);

  const toggle = (key) => setOpen((current) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  const sortBy = (field) => setSort((current) => ({
    by: field,
    order: current.by === field ? (current.order === "asc" ? "desc" : "asc") : field === "name" ? "asc" : "desc",
  }));
  const head = (field, text, props) => {
    const direction = sort.by === field ? sort.order : null;
    return (
      <TableHead key={field} aria-sort={ariaSort(direction)} {...props}>
        <TableSortButton direction={direction} onClick={() => sortBy(field)}>{text}</TableSortButton>
      </TableHead>
    );
  };

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
        <h2 className="text-base font-semibold text-foreground">Where usage goes</h2>
        <SegmentedControl
          size="sm"
          ariaLabel="Group usage by"
          options={Object.entries(DIMENSIONS).map(([value, entry]) => ({ value, label: entry.label }))}
          value={dimension}
          onChange={(value) => {
            setDimension(value);
            setOpen(new Set());
            setShowAll(false);
          }}
        />
      </div>
      {groups.length === 0 ? (
        <p className="px-5 pb-8 pt-3 text-sm text-muted-foreground sm:px-6">No requests in this period.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {head("name", label, { className: "w-full" })}
              {COLUMNS.map((column) => head(column.field, column.label, { numeric: true, className: cn(column.className, "font-medium text-muted-foreground") }))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((group) => {
              const expanded = open.has(group.groupKey);
              return (
                <Fragment key={group.groupKey}>
                  <TableRow>
                    <TableCell className="w-full max-w-0 py-1.5">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => toggle(group.groupKey)}
                        className="flex min-h-9 w-full min-w-0 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
                      >
                        <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", expanded && "rotate-90")} />
                        <span className="truncate font-medium" title={group.groupKey}>{group.groupKey}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{formatPercent(group.summary.cost, totalCost)}</span>
                      </button>
                    </TableCell>
                    {COLUMNS.map((column) => (
                      <TableCell key={column.field} numeric className={cn("py-1.5", column.className)}>
                        {column.field === "requests"
                          ? <RequestCount value={group.summary.requests} href={hrefFor(filter?.(group.items[0]))} />
                          : column.format(group.summary[column.field])}
                      </TableCell>
                    ))}
                  </TableRow>
                  {expanded ? group.items.map((item) => (
                    <TableRow key={item.key} className="bg-muted/60 text-sm text-muted-foreground">
                      <TableCell className="w-full max-w-0 truncate py-2 !pl-11 sm:!pl-12" title={detail(item)}>
                        {itemEntity ? <StatisticsButton entity={itemEntity(item)} period={period}>{detail(item)}</StatisticsButton> : detail(item)}
                      </TableCell>
                      {COLUMNS.map((column) => (
                        <TableCell key={column.field} numeric className={cn("py-2", column.className, "font-normal")}>
                          {column.field === "requests"
                            ? <RequestCount value={item.requests} href={hrefFor(itemFilter?.(item))} />
                            : column.format(item[column.field])}
                        </TableCell>
                      ))}
                    </TableRow>
                  )) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
      {groups.length > VISIBLE_ROWS ? (
        <div className="border-t border-border px-3 py-2">
          <Button variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>
            {showAll ? "Show fewer" : <><span>Show all</span> <span>{groups.length}</span></>}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

GroupedUsageCard.propTypes = { stats: PropTypes.object, period: PropTypes.string.isRequired };
