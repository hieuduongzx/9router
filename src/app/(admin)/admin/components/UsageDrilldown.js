"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import PropTypes from "prop-types";
import { ArrowLeft, ArrowRight } from "lucide-react";

import Drawer from "@/shared/components/Drawer";
import EmptyState from "@/shared/components/EmptyState";
import PeriodDropdown from "@/shared/components/PeriodDropdown";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { requestListUrl } from "@/shared/utils/requestLinks";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { formatDateTime } from "@/shared/components/usageFormat";
import { getUsagePeriodLabel } from "@/shared/constants/usagePeriods";
import { getRelativeTime } from "@/shared/utils";
import { cn } from "@/shared/utils/cn";
import RankedList, { toFigures } from "./RankedList";
import TrendChart, { hasTrend } from "./TrendChart";
import { METRICS, METRIC_BY_VALUE, formatCompact, formatCurrency, formatExact, formatLatency, formatPercent } from "./overviewFormat";

const CHART_HEIGHT = 200;
const isOwnerless = (entity) => entity.type === "user" && entity.id.startsWith("__");
const isGeneric = (entity) => isOwnerless(entity) || !entity.id;

function breakdownUrl({ type, id, provider }, period) {
  return `/api/usage/breakdown?${new URLSearchParams({ type, id, period, ...(type === "model" ? { provider } : {}) })}`;
}

/** Whose requests the figures count, so a row opened from another subject is not misread. */
function scopeOf(entity, subject) {
  if (entity.id === "__local__") return "Requests that arrived without an API key";
  if (entity.id === "__unassigned__") return "Requests with keys that were deleted or have no owner";
  if (entity.type === "user") return "Every request made with this account's keys";
  if (entity.type === "provider") return "Requests from every account to this provider";
  return entity.provider && subject ? `Requests from every account to this model on ${subject.providerName}` : "Requests from every account to this model";
}

const accountRow = (user) => ({
  ...toFigures(user), key: `user|${user.id}`, name: user.name, generic: user.id.startsWith("__"),
  entity: { type: "user", id: user.id, name: user.name },
});
const modelRow = (withProvider) => (model) => ({
  ...toFigures(model), key: `model|${model.provider}|${model.id}`, name: model.name, generic: !model.id,
  note: withProvider ? model.providerName : "",
  entity: { type: "model", id: model.id, provider: model.provider, name: model.name },
});
const providerRow = (provider) => ({
  ...toFigures(provider), key: `provider|${provider.id}`, name: provider.name, generic: !provider.id,
  entity: { type: "provider", id: provider.id, name: provider.name },
});
const keyRow = (key) => ({
  ...toFigures(key),
  key: `key|${key.id || key.tail}`,
  name: key.name || (key.deleted ? (key.tail ? `Deleted key ending in ${key.tail}` : "Deleted key") : "Key without a name"),
  generic: !key.name,
});

function listsOf(type, data) {
  const accounts = { title: "Accounts", rows: data.users?.map(accountRow) };
  if (type === "provider") return [{ title: "Models", rows: data.models.map(modelRow(false)) }, accounts];
  if (type === "model") return [accounts, { title: "Providers with this model", rows: data.providers.map(providerRow) }];
  return [
    { title: "Models", rows: data.models.map(modelRow(true)) },
    { title: "Providers", rows: data.providers.map(providerRow) },
    // Empty only for requests that came without a key.
    { title: "API keys", rows: data.keys.map(keyRow) },
  ].filter((list) => list.rows.length > 0);
}

function Figure({ tint = "bg-card", label, value, children }) {
  return (
    <div className={cn("min-w-0 px-4 py-3.5", tint)}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>
        <span className="font-display mt-1 block truncate text-xl leading-7">{value}</span>
        <span className="mt-0.5 flex flex-col text-xs text-muted-foreground">{children}</span>
      </dd>
    </div>
  );
}

Figure.propTypes = { tint: PropTypes.string, label: PropTypes.string.isRequired, value: PropTypes.node, children: PropTypes.node };

function Share({ value, children }) {
  return <span><span>{value}</span> <span>{children}</span></span>;
}

Share.propTypes = { value: PropTypes.string.isRequired, children: PropTypes.string.isRequired };

function Figures({ data }) {
  const { totals, byStatus, latency, system } = data;
  const { requests, tokens, cost } = toFigures(totals);
  const share = (part, whole) => formatPercent(whole > 0 ? (part / whole) * 100 : 0);
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border @min-[34rem]:grid-cols-3">
      <Figure tint="bg-tint-orange" label="Spend" value={formatCurrency(cost)}><Share value={share(cost, system.cost)}>of all spend</Share></Figure>
      <Figure tint="bg-tint-blue" label="Requests" value={formatExact(requests)}><Share value={share(requests, system.requests)}>of all requests</Share></Figure>
      <Figure tint="bg-tint-violet" label="Tokens" value={formatCompact(tokens)}>
        <Share value={share(tokens, system.tokens)}>of all tokens</Share>
        <span>{`${formatCompact(totals.promptTokens)} in, ${formatCompact(totals.completionTokens)} out, ${share(totals.cachedTokens, totals.promptTokens)} of input cached`}</span>
      </Figure>
      <Figure tint="bg-tint-green" label="Success rate" value={share(byStatus.success, requests)}><span>{`${formatExact(byStatus.error)} failed, ${formatExact(byStatus.rate_limited)} rate limited`}</span></Figure>
      <Figure label="Typical response" value={latency.count ? formatLatency(latency.p50) : "—"}><span>{latency.count ? `95% within ${formatLatency(latency.p95)}` : "No timing was recorded"}</span></Figure>
      <Figure label="Last request" value={getRelativeTime(totals.lastUsed)}><span>{formatDateTime(totals.lastUsed)}</span></Figure>
    </dl>
  );
}

Figures.propTypes = { data: PropTypes.object.isRequired };

function LoadingView() {
  return (
    <div role="status" aria-label="Loading statistics" className="flex flex-col gap-6">
      <Skeleton className="h-48 rounded-lg" />
      <Skeleton className="h-60 rounded-lg" />
      <div className="grid gap-6 @min-[34rem]:grid-cols-2">
        {Array.from({ length: 2 }, (_, list) => (
          <div key={list} className="grid gap-4">
            {Array.from({ length: 4 }, (_, row) => <Skeleton key={row} className="h-9" />)}
          </div>
        ))}
      </div>
    </div>
  );
}

function Statistics({ data, entity, metric, onMetric, periodLabel, onOpen }) {
  if (data.totals.requests === 0) {
    return <EmptyState title="No requests in this period" description="Choose a longer time range to look further back." />;
  }
  const lists = listsOf(entity.type, data);
  return (
    <>
      <Figures data={data} />
      <section aria-label="Trend" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Over time</h3>
            <p className="text-xs text-muted-foreground">{periodLabel}</p>
          </div>
          <SegmentedControl ariaLabel="Show and rank by" options={METRICS} value={metric} onChange={onMetric} />
        </div>
        {hasTrend(data.points, metric)
          ? <TrendChart points={data.points} metric={metric} periodLabel={periodLabel} height={CHART_HEIGHT} />
          : (
            <div className="grid place-items-center rounded-lg border" style={{ minHeight: CHART_HEIGHT }}>
              <EmptyState compact title={`No ${METRIC_BY_VALUE[metric].label.toLowerCase()} recorded in this period`} />
            </div>
          )}
      </section>
      <div className={cn("grid min-w-0 gap-x-6 gap-y-8 @min-[34rem]:grid-cols-2", lists.length === 3 && "@min-[44rem]:grid-cols-3")}>
        {lists.map(({ title, rows }) => (
          <section key={title} aria-label={title} className="min-w-0 border-t pt-4">
            <h3 className="mb-1 text-sm font-semibold">{title}</h3>
            <div className="-mx-2"><RankedList rows={rows} metric={metric} onOpen={onOpen} /></div>
          </section>
        ))}
      </div>
    </>
  );
}

Statistics.propTypes = {
  data: PropTypes.object.isRequired,
  entity: PropTypes.object.isRequired,
  metric: PropTypes.string.isRequired,
  onMetric: PropTypes.func.isRequired,
  periodLabel: PropTypes.string.isRequired,
  onOpen: PropTypes.func.isRequired,
};

function FooterLinks({ entity, period }) {
  const provider = entity.type === "provider" ? entity.id : entity.provider;
  const filters = entity.type === "user" ? { userId: entity.id } : {
    ...(entity.type === "model" && entity.id ? { model: entity.id } : {}),
    ...(provider ? { provider } : {}),
  };
  let page = null;
  if (entity.type === "user" && !isOwnerless(entity)) page = { href: `/admin/users/${encodeURIComponent(entity.id)}`, label: "Open account" };
  else if (provider) page = { href: `/admin/providers/${encodeURIComponent(provider)}`, label: "Open provider" };
  // An empty filter would list everyone's requests, which is not what was asked for.
  const canList = Object.keys(filters).length > 0;
  if (!page && !canList) return null;
  return (
    <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 mt-auto flex flex-wrap justify-end gap-2 border-t bg-card px-5 py-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6">
      {page ? <Button asChild variant="outline"><Link href={page.href}>{page.label}</Link></Button> : null}
      {canList ? <Button asChild variant="outline"><Link href={requestListUrl(true, period, filters)}><span>View requests</span><ArrowRight aria-hidden /></Link></Button> : null}
    </div>
  );
}

FooterLinks.propTypes = { entity: PropTypes.object.isRequired, period: PropTypes.string.isRequired };

/**
 * Statistics of one account, model or provider, read without leaving the page. Rows in
 * its breakdowns open in the same drawer, and Back returns to the row they came from.
 * Mount it with a new `key` for every opening; it keeps its content while it slides out.
 */
export default function UsageDrilldown({ isOpen, entity, initialPeriod, initialMetric, returnFocusTo, onClose }) {
  const [trail, setTrail] = useState([entity]);
  const [period, setPeriod] = useState(initialPeriod);
  const [metric, setMetric] = useState(initialMetric);
  // Answers by URL, so Back shows what was there without loading it again.
  const [answers, setAnswers] = useState({});
  // Where focus goes once the view it belongs to is on screen: a row key, or "back".
  const pendingFocus = useRef(null);
  const contentRef = useRef(null);
  const backRef = useRef(null);

  const current = trail.at(-1);
  const previous = trail.at(-2);
  const url = breakdownUrl(current, period);
  const answer = answers[url];
  const missing = !answer;

  useEffect(() => {
    if (!isOpen || !missing) return undefined;
    const controller = new AbortController();
    (async () => {
      let next;
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        const body = await response.json().catch(() => null);
        next = response.ok && body ? { data: body } : { error: response.status === 404 ? "This account no longer exists." : "Check that the server is running, then try again." };
      } catch {
        next = { error: "Check that the server is running, then try again." };
      }
      if (!controller.signal.aborted) setAnswers((all) => ({ ...all, [url]: next }));
    })();
    return () => controller.abort();
  }, [isOpen, missing, url]);

  // The row that was pressed is gone once the view changes, and focus would go with it.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    if (target === "back") {
      pendingFocus.current = null;
      backRef.current?.focus();
    } else if (!missing) {
      pendingFocus.current = null;
      const row = [...(contentRef.current?.querySelectorAll("[data-row]") || [])].find((element) => element.dataset.row === target);
      (row || contentRef.current)?.focus();
    }
  }, [trail, missing]);

  // The dialog has no trigger of its own to return focus to.
  useEffect(() => {
    if (isOpen) return undefined;
    const timer = setTimeout(() => returnFocusTo?.current?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(timer);
  }, [isOpen, returnFocusTo]);

  const open = (next, row) => {
    pendingFocus.current = "back";
    setTrail((all) => [...all.slice(0, -1), { ...all.at(-1), openedRow: row.dataset.row }, next]);
  };
  const goBack = () => {
    pendingFocus.current = previous.openedRow;
    setTrail((all) => all.slice(0, -1));
  };
  const retry = () => setAnswers(({ [url]: failed, ...rest }) => rest);

  const subject = answer?.data?.subject;
  const periodLabel = getUsagePeriodLabel(period);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      width="xl"
      title={<span data-i18n-skip={isGeneric(current) ? undefined : "true"}>{current.name}</span>}
      headerActions={<PeriodDropdown value={period} onChange={setPeriod} />}
    >
      <div ref={contentRef} tabIndex={-1} className="@container flex min-h-full min-w-0 flex-col gap-6 outline-none">
        <div className="flex flex-col items-start gap-2">
          {previous ? (
            <Button ref={backRef} variant="ghost" size="sm" className="-ml-2.5 max-w-full" onClick={goBack}>
              <ArrowLeft aria-hidden />
              <span className="min-w-0 truncate">Back to <span data-i18n-skip={isGeneric(previous) ? undefined : "true"}>{previous.name}</span></span>
            </Button>
          ) : null}
          <p className="text-sm text-muted-foreground">{scopeOf(current, subject)}</p>
        </div>
        {missing ? <LoadingView /> : null}
        {answer?.error ? (
          <Alert variant="destructive">
            <AlertTitle>Statistics did not load</AlertTitle>
            <AlertDescription>
              <p>{answer.error}</p>
              <Button variant="outline" size="sm" className="mt-1" onClick={retry}>Try again</Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {answer?.data ? <Statistics key={url} data={answer.data} entity={current} metric={metric} onMetric={setMetric} periodLabel={periodLabel} onOpen={open} /> : null}
        <FooterLinks entity={current} period={period} />
      </div>
    </Drawer>
  );
}

UsageDrilldown.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  entity: PropTypes.shape({
    type: PropTypes.oneOf(["user", "model", "provider"]).isRequired,
    id: PropTypes.string.isRequired,
    provider: PropTypes.string,
    name: PropTypes.string.isRequired,
  }).isRequired,
  initialPeriod: PropTypes.string.isRequired,
  initialMetric: PropTypes.string.isRequired,
  returnFocusTo: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};
