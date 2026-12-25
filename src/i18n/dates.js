const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE = new RegExp(`^(${MONTHS.join("|")}) (\\d{1,2})(?:, (\\d{4}))?(?:, (\\d{1,2}):(\\d{2}(?::\\d{2})?)(?: ([AP])M)?)?$`);

/**
 * "Dec 24, 2026, 09:32 AM" in the reader's language, or null when the text is not
 * a date. The interface formats every date in English so the server and the browser
 * agree; this runs with the other translations, once the page is hydrated.
 */
export function translateDate(text, locale) {
  const match = DATE.exec(text);
  if (!match) return null;
  const [, month, day, year, hour, rest, half] = match;
  // 2024 is a leap year, so "Feb 29" without a year stays valid.
  const date = new Date(Number(year || 2024), MONTHS.indexOf(month), Number(day));
  let shown;
  try {
    shown = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }).format(date);
  } catch {
    return null;
  }
  if (!hour) return shown;
  const hours = half ? (Number(hour) % 12) + (half === "P" ? 12 : 0) : Number(hour);
  return `${shown}, ${String(hours).padStart(2, "0")}:${rest}`;
}
