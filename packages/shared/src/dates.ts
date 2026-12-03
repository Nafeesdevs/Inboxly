/**
 * Timezone-correct date helpers. "Tomorrow" means tomorrow in the USER's timezone
 * (e.g. Asia/Kolkata), not the server's. Dates are stored in UTC and displayed locally.
 */

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

function partsIn(date: Date, timeZone: string): Record<string, number> {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const out: Record<string, number> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return out;
}

export function zonedToday(nowIso: string, timeZone: string): Ymd {
  const p = partsIn(new Date(nowIso), timeZone);
  return { y: p.year!, m: p.month!, d: p.day! };
}

export function addDays(ymd: Ymd, days: number): Ymd {
  const t = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + days));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function weekdayOf(ymd: Ymd): number {
  return new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)).getUTCDay();
}

export function ymdToIso(ymd: Ymd): string {
  return `${ymd.y}-${String(ymd.m).padStart(2, "0")}-${String(ymd.d).padStart(2, "0")}`;
}

export function isoToYmd(iso: string): Ymd {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return { y, m, d };
}

/** Next occurrence of a weekday (0=Sun). If today is that day, returns next week's. */
export function nextWeekday(today: Ymd, weekday: number): Ymd {
  const diff = (weekday - weekdayOf(today) + 7) % 7 || 7;
  return addDays(today, diff);
}

/** Convert a wall-clock time in a timezone into a UTC ISO string. Handles DST correctly. */
export function zonedTimeToUtcIso(ymd: Ymd, hour: number, minute: number, timeZone: string): string {
  const guess = Date.UTC(ymd.y, ymd.m - 1, ymd.d, hour, minute);
  const p = partsIn(new Date(guess), timeZone);
  const asIfUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  const offset = asIfUtc - guess;
  return new Date(guess - offset).toISOString();
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Monday, 16 November 2026" */
export function formatLongDate(iso: string): string {
  const ymd = isoToYmd(iso);
  return `${DAYS[weekdayOf(ymd)]}, ${ymd.d} ${MONTHS[ymd.m - 1]} ${ymd.y}`;
}

/** All the ways a date may legitimately appear in an email, for Fact-Lock matching. */
export function dateSurfaceForms(iso: string): string[] {
  const ymd = isoToYmd(iso);
  const month = MONTHS[ymd.m - 1]!;
  const day = DAYS[weekdayOf(ymd)]!;
  return [
    iso,
    `${ymd.d} ${month}`,
    `${month} ${ymd.d}`,
    `${ymd.d} ${month.slice(0, 3)}`,
    `${month.slice(0, 3)} ${ymd.d}`,
    `${String(ymd.d).padStart(2, "0")}/${String(ymd.m).padStart(2, "0")}/${ymd.y}`,
    `${ymd.d}/${ymd.m}/${ymd.y}`,
    day,
  ].map((s) => s.toLowerCase());
}

export function formatInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}
