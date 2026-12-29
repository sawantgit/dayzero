const DAY = 86_400_000;
const toUtc = (d: string) => Date.parse(`${d}T00:00:00Z`);

export const isIsoDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toUtc(d)) && new Date(toUtc(d)).toISOString().slice(0, 10) === d;
export const addDays = (d: string, n: number) => new Date(toUtc(d) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY);

export function todayIn(timezone: string, now = new Date()) {
  const fmt = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try { return fmt(timezone); } catch { return fmt("Asia/Kolkata"); }
}

/** DayZero counts every date from launch: "Day −42", "Day 0", "Day +3". */
export function dayLabel(date: string, target: string | null) {
  if (!target) return "";
  const n = daysBetween(target, date);
  return n === 0 ? "Day 0" : n < 0 ? `Day −${-n}` : `Day +${n}`;
}

export function formatDate(d: string, withYear = false) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(toUtc(d));
}

/** "Today", "Tomorrow", "Friday", then the date itself. */
export function nearDate(d: string, today: string) {
  const n = daysBetween(today, d);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 1 && n < 7 ? new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(toUtc(d)) : formatDate(d);
}
export function hourIn(timezone: string, now = new Date()) {
  const h = (tz: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(now));
  try { return h(timezone); } catch { return h("Asia/Kolkata"); }
}
