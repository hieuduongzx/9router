"use client";

import PropTypes from "prop-types";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { CHART_GRID, CHART_TICK } from "@/shared/utils/chartTheme";
import { cn } from "@/shared/utils/cn";
import ChartTooltip from "./ChartTooltip";

const AXIS = 44;
const EDGE = 8;
const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const SHORT = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** Round axis steps (1, 2, 2.5 or 5 times a power of ten) that cover `top`. */
function axisTicks(top) {
  const rough = top / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * unit).find((candidate) => candidate >= rough);
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, index) => Number((index * step).toPrecision(6)));
}

/**
 * Evenly spread dates, dropping any that would touch "Today" or the last day.
 * A phone fits fewer, so there the gap has to be wider.
 */
const DATE_GAP = 3;
const PHONE_GAP = 8;
function dateMarks(day, days) {
  let shownOnPhone = -PHONE_GAP;
  return [1, 7, 13, 19, 25]
    .filter((mark) => Math.abs(mark - day) >= DATE_GAP && days - mark >= DATE_GAP)
    .map((mark) => {
      const phone = Math.abs(mark - day) >= PHONE_GAP - 1 && days - mark >= PHONE_GAP && mark - shownOnPhone >= PHONE_GAP;
      if (phone) shownOnPhone = mark;
      return { mark, phone };
    });
}

function Swatch({ className, dashed, children }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg aria-hidden width="14" height="2" className={className}>
        <line x1="0" y1="1" x2="14" y2="1" stroke="currentColor" strokeWidth="2" strokeDasharray={dashed ? "3 2" : undefined} />
      </svg>
      <span>{children}</span>
    </span>
  );
}
Swatch.propTypes = { className: PropTypes.string, dashed: PropTypes.bool, children: PropTypes.node };

/**
 * Running total for the month: what was spent, where it lands at the current
 * pace, last month for comparison and the budget line when one is set.
 */
export default function MonthSpendChart({ data, budgetUsd = null, height = 210 }) {
  const { rows, day, days, month, spent, forecast, previousTotal } = data;
  const top = Math.max(spent, forecast, previousTotal || 0, budgetUsd || 0, 1);
  const ticks = axisTicks(top);
  const at = (date) => `calc(${AXIS}px + (100% - ${AXIS + EDGE}px) * ${(date - 1) / (days - 1)})`;
  const hasForecast = day < days;

  return (
    <div className="min-w-0">
      <div
        style={{ height }}
        role="img"
        aria-label={`Spent ${MONEY.format(spent)} so far this month, about ${MONEY.format(forecast)} by the end of it`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 10, right: EDGE, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="month-spend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chip-cost)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--chip-cost)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} {...CHART_GRID} />
            <XAxis dataKey="day" type="number" domain={[1, days]} hide />
            <YAxis tickLine={false} axisLine={false} tick={{ ...CHART_TICK, textAnchor: "start", dx: -AXIS + 8 }} width={AXIS} domain={[0, ticks[ticks.length - 1]]} ticks={ticks} tickFormatter={(value) => SHORT.format(value)} />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeDasharray: "2 3" }}
              content={<ChartTooltip labelFormatter={(value) => `${month} ${value}`} valueFormatter={(value) => MONEY.format(value)} />}
            />
            <ReferenceLine x={day} stroke="var(--muted-foreground)" strokeDasharray="3 3" strokeWidth={1} />
            {budgetUsd ? <ReferenceLine y={budgetUsd} stroke="var(--destructive)" strokeDasharray="4 3" strokeWidth={1} /> : null}
            {previousTotal ? <Line dataKey="previous" name="Last month" stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="2 3" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} /> : null}
            <Area dataKey="actual" name="This month" stroke="var(--chip-cost)" strokeWidth={2} fill="url(#month-spend-fill)" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
            {hasForecast ? <Line dataKey="forecast" name="Forecast" stroke="var(--forecast)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} /> : null}
            <ReferenceDot x={day} y={spent} r={3.5} fill="var(--background)" stroke="var(--chip-cost)" strokeWidth={2} />
            {hasForecast ? <ReferenceDot x={days} y={forecast} r={3.5} fill="var(--background)" stroke="var(--forecast)" strokeWidth={2} /> : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div aria-hidden className="relative h-6 rounded-sm border bg-card text-[11px] font-medium leading-[22px] text-muted-foreground">
        {dateMarks(day, days).map(({ mark, phone }) => (
          <span key={mark} className={cn("absolute -translate-x-1/2 whitespace-nowrap", !phone && "max-sm:hidden")} style={{ left: at(mark) }}>{`${month} ${mark}`}</span>
        ))}
        <span className="absolute -translate-x-1/2 whitespace-nowrap text-foreground" style={{ left: `clamp(2rem, ${at(day)}, 100% - 2rem)` }}>Today</span>
        {days - day >= DATE_GAP ? <span className={cn("absolute right-1.5 whitespace-nowrap", days - day < PHONE_GAP && "max-sm:hidden")}>{`${month} ${days}`}</span> : null}
      </div>

      <div className="mt-3 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <Swatch className="text-chip-cost">This month</Swatch>
        {hasForecast ? <Swatch dashed className="text-forecast">Forecast</Swatch> : null}
        {previousTotal ? <Swatch dashed className="text-muted-foreground">Last month</Swatch> : null}
        {budgetUsd ? <Swatch dashed className="text-destructive">Budget</Swatch> : null}
      </div>
    </div>
  );
}

MonthSpendChart.propTypes = { data: PropTypes.object.isRequired, budgetUsd: PropTypes.number, height: PropTypes.number };
