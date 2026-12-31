"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { cn } from "@/shared/utils/cn";
import { CHART_COLORS, chartFill } from "@/shared/utils/chartTheme";
import { requestListUrl, timeRangeUrl } from "@/shared/utils/requestLinks";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FILTERS = [
  { value: "requests", label: "All calls" },
  { value: "failed", label: "Errors" },
  { value: "images", label: "Images" },
];
const STATUS = [
  { id: "success", label: "Succeeded", color: CHART_COLORS.succeeded },
  { id: "error", label: "Failed", color: CHART_COLORS.failed },
  { id: "rate_limited", label: "Rate limited", color: CHART_COLORS.limited },
  { id: "other", label: "Other", color: CHART_COLORS.muted },
];
const count = new Intl.NumberFormat("en-US");
const pad = (n) => String(n).padStart(2, "0");

function Clock({ activity, slot }) {
  const base = activity.start == null ? 0 : activity.start / 60000 + activity.offset;
  const time = (position) => {
    const minutes = Math.floor(base + position * activity.minutes) % 1440;
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  };
  return <span className="whitespace-nowrap tabular-nums">{time(slot)}–{time(slot + 1)}</span>;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * The stretch of time a bar stands for. Rolling windows count from their start and
 * "today" by clock hour; weekday cells can add up several weeks, so they have no
 * single range.
 */
function slotRange(activity, slot, now) {
  if (activity.weekly) return null;
  const width = activity.minutes * MINUTE;
  let start;
  if (activity.start != null) start = activity.start + slot * width;
  else {
    const offset = activity.offset * MINUTE;
    const hour = Math.floor((now + offset) / HOUR);
    start = (hour - ((hour - slot) % 24 + 24) % 24) * HOUR - offset;
  }
  return { start, end: start + width - 1 };
}

function ActivityPlot({ activity, metric, system }) {
  const { buckets, weekly, offset } = activity;
  const color = CHART_COLORS[metric];
  const fill = chartFill(color);
  // Pointing previews a bar; a click or the keyboard keeps it, so the link below can be reached.
  const [hover, setHover] = useState(null);
  const [picked, setPicked] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const top = buckets.reduce((best, entry, i) => entry[metric] > buckets[best][metric] ? i : best, 0);
  const high = buckets[top][metric];
  const total = buckets.reduce((n, entry) => n + entry[metric], 0);
  const slot = hover ?? picked ?? top;
  const columns = weekly ? 24 : buckets.length;
  const template = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };
  const offsetMins = Math.abs(offset % 60);
  const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
  const navigate = (event) => {
    if (!Object.hasOwn(direction, event.key)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(buckets.length - 1, Number(event.target.dataset.slot) + direction[event.key]));
    event.currentTarget.querySelector(`[data-slot="${next}"]`)?.focus();
  };
  const selected = buckets[slot];
  const range = selected.requests ? slotRange(activity, slot, now) : null;
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1 text-xs text-muted-foreground">
        <span className="flex items-baseline gap-1.5"><strong className="font-display text-lg text-foreground">{count.format(total)}</strong>
          <span>{metric === "images" ? "successful image calls" : metric === "failed" ? "failed or rate limited" : "requests"}</span>
        </span>
        <span className="font-mono">UTC{offset >= 0 ? "+" : "−"}{Math.floor(Math.abs(offset) / 60)}{offsetMins ? `:${pad(offsetMins)}` : ""}</span>
      </div>
      <div className={weekly ? "grid grid-cols-[auto_minmax(0,1fr)] gap-x-2" : ""}>
        {weekly ? (
          <div aria-hidden className="grid grid-rows-7 gap-0.5 text-right text-xs leading-none text-muted-foreground">
            {DAYS.map((day) => <span key={day} className="self-center">{day}</span>)}
          </div>
        ) : null}
        <div className={cn("grid min-w-0 gap-0.5", weekly ? "h-36 grid-rows-7" : "h-32 items-end border-b")}
          style={template} role="group" aria-label={activity.minutes === 60 ? "Activity by hour" : "Activity by time"} onKeyDown={navigate} onPointerLeave={() => setHover(null)}
          onFocus={() => setNow(Date.now())}>
          {buckets.map((entry, index) => {
            const value = entry[metric];
            const intensity = high ? Math.sqrt(value / high) : 0;
            return (
              <button key={index} type="button" data-slot={index} tabIndex={index === slot ? 0 : -1}
                aria-pressed={index === slot} onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(index); }}
                onFocus={() => setPicked(index)} onClick={() => setPicked(index)}
                className={cn("relative flex h-full min-w-0 items-end rounded-[2px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  slot === index && high > 0 && "ring-1 ring-foreground")}>
                <span className="sr-only">
                  {weekly ? <span>{DAYS[Math.floor(index / 24)]}</span> : null} <Clock activity={activity} slot={index} /> · {count.format(value)}
                </span>
                <span aria-hidden className="block w-full rounded-[2px] bg-secondary" style={{
                  height: weekly ? "100%" : `${Math.max(2, high ? value / high * 100 : 0)}%`,
                  backgroundColor: value ? weekly
                    ? `color-mix(in oklab, ${color} ${18 + intensity * 82}%, var(--secondary))`
                    : fill : undefined,
                  boxShadow: value && !weekly ? `inset 0 0 0 1px ${color}` : undefined,
                }} />
              </button>
            );
          })}
        </div>
        <div className="col-start-2 mt-2 grid text-xs text-muted-foreground" style={template} aria-hidden>
          {buckets.slice(0, columns).map((_, i) => {
            const at = activity.start == null ? i * 60 : Math.floor(activity.start / 60_000 + offset + i * activity.minutes);
            const text = activity.start == null ? pad(i) : `${pad(Math.floor(at / 60) % 24)}:${pad(at % 60)}`;
            return i % Math.ceil(columns / (columns === 24 ? 6 : 3)) === 0
              ? <span key={i} style={{ gridColumn: i + 1 }}>{text}</span> : null;
          })}
        </div>
      </div>
      <div className="mt-3 flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {high ? (
          <span className="flex flex-wrap items-center gap-x-2" role="status">
            <span>{slot === top ? "Peak" : "Selected"}</span>
            {weekly ? <span>{DAYS[Math.floor(slot / 24)]}</span> : null}
            <Clock activity={activity} slot={slot} />
            <strong className="text-foreground">{count.format(selected[metric])}</strong>
          </span>
        ) : <span role="status">{metric === "images" ? "No successful image requests in this period" : "No matching requests in this period"}</span>}
        {high && range ? (
          <Link className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            href={timeRangeUrl(system, range.start, range.end)}>
            <span>View all requests at this time</span><ArrowRight aria-hidden className="size-3.5" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function Outcomes({ byStatus, system, period }) {
  const total = STATUS.reduce((sum, { id }) => sum + (Number(byStatus[id]) || 0), 0);
  const percent = total ? Math.round(1000 * (byStatus.success || 0) / total) / 10 : null;
  const rows = STATUS.filter(({ id }) => id !== "other" || byStatus.other);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-4 border-t p-4 @min-[43rem]:flex-col @min-[43rem]:justify-center @min-[43rem]:border-t-0 @min-[43rem]:border-l">
      <div className="relative mx-auto grid size-[7.25rem] shrink-0 place-items-center">
        <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" fill="none" strokeWidth="8">
          <circle cx="50" cy="50" r="45" stroke="var(--secondary)" />
          {total > 0 && rows.map(({ id, color }, i) => {
            const start = rows.slice(0, i).reduce((sum, row) => sum + (byStatus[row.id] || 0), 0);
            const share = 100 * (byStatus[id] || 0) / total;
            return share > 0 ? <circle key={id} cx="50" cy="50" r="45" pathLength="100" stroke={color}
              strokeDasharray={`${share} 100`} strokeDashoffset={-100 * start / total} /> : null;
          })}
        </svg>
        <div className="max-w-20 text-center text-balance">
          <p className="font-display text-lg">{percent == null ? "—" : percent === 100 && byStatus.success < total ? ">99.9%" : `${percent}%`}</p>
          <p className="text-xs text-muted-foreground">Success rate</p>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 basis-40 @min-[43rem]:flex-none">
        {rows.map(({ id, label, color }) => (
          <li key={id}>
            {id === "other" ? (
              <div className="flex justify-between px-2 py-1.5 text-xs"><span>{label}</span>{count.format(byStatus[id])}</div>
            ) : (
              <Link href={requestListUrl(system, period, { status: id })}
                className="flex min-h-9 items-center gap-2 rounded-md px-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="flex-1">{label}</span><span className="font-medium">{count.format(byStatus[id] || 0)}</span>
                <ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function RequestActivity({ stats, period, periodLabel, system = false }) {
  const [metric, setMetric] = useState("requests");
  if (!stats.activity?.buckets?.length || !stats.byStatus) return null;
  return (
    <section aria-labelledby="hourly-traffic" className="@container min-w-0 rounded-lg border bg-card">
      <div className="grid min-w-0 @min-[43rem]:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="hourly-traffic" className="text-sm font-semibold">{stats.activity.minutes === 60 ? "Activity by hour" : "Activity by time"}</h2>
              <p className="text-xs text-muted-foreground">{periodLabel}</p>
            </div>
            <SegmentedControl options={FILTERS} value={metric} onChange={setMetric} ariaLabel="Activity type" />
          </div>
          <ActivityPlot key={`${period}-${metric}`} activity={stats.activity} metric={metric} system={system} />
        </div>
        <Outcomes byStatus={stats.byStatus} period={period} system={system} />
      </div>
    </section>
  );
}
