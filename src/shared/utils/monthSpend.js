/**
 * A calendar month of spend from the daily points of `/api/usage/chart?period=60d`.
 * Points end today and carry only a "Dec 24" label, so the last label says which
 * day (in the server's time zone) today is.
 */
const PACE_DAYS = 7;
const sum = (points) => points.reduce((total, point) => total + (Number(point?.cost) || 0), 0);

function lastDay(points, now) {
  const label = points[points.length - 1]?.label;
  const parsed = label ? new Date(`${label} ${now.getFullYear()}`) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return null;
  // On New Year's Eve the server can already be in January, or still in December.
  const drift = (parsed - now) / 86_400_000;
  if (drift > 180) parsed.setFullYear(parsed.getFullYear() - 1);
  else if (drift < -180) parsed.setFullYear(parsed.getFullYear() + 1);
  return parsed;
}

export function buildMonthSpend(points, now = new Date()) {
  const today = Array.isArray(points) && points.length ? lastDay(points, now) : null;
  if (!today) return null;

  const day = today.getDate();
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysBefore = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
  const current = points.slice(-day);
  const earlier = points.slice(0, -day);
  // A month cut off at the start would draw a wrong running total, so it is left out.
  const previous = earlier.length >= daysBefore ? earlier.slice(-daysBefore) : null;

  const spent = sum(current);
  // Today is not over, so the pace comes from the full days before it.
  const full = points.slice(-PACE_DAYS - 1, -1);
  const perDay = full.length ? sum(full) / full.length : 0;
  const forecast = spent + perDay * (days - day);

  let running = 0;
  let runningBefore = 0;
  const rows = Array.from({ length: days }, (_, index) => {
    const date = index + 1;
    if (date <= day) running += Number(current[index]?.cost) || 0;
    if (previous && date <= daysBefore) runningBefore += Number(previous[index]?.cost) || 0;
    return {
      day: date,
      actual: date <= day ? running : null,
      forecast: date >= day ? spent + perDay * (date - day) : null,
      previous: previous && date <= daysBefore ? runningBefore : null,
    };
  });

  return {
    rows,
    day,
    days,
    month: today.toLocaleDateString("en-US", { month: "short" }),
    spent,
    perDay,
    forecast,
    previousTotal: previous ? sum(previous) : null,
  };
}
