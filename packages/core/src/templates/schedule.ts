import { addDays, formatLongDate, weekdayOf, ymdToIso, zonedTimeToUtcIso, zonedToday } from "@inboxly/shared";

export type ScheduleKind = "none" | "daily" | "weekdays" | "weekly";

/**
 * Next run time for a template, in the USER's timezone ("every weekday at 18:00 IST").
 * Pure function so it can be unit-tested for DST and day boundaries.
 */
export function computeNextRun(opts: { kind: ScheduleKind; time: string | null; weekday: number | null; timezone: string; after: Date }): Date | null {
  if (opts.kind === "none" || !opts.time) return null;
  const m = opts.time.match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  const today = zonedToday(opts.after.toISOString(), opts.timezone);

  for (let i = 0; i <= 8; i++) {
    const day = addDays(today, i);
    const wd = weekdayOf(day);
    if (opts.kind === "weekdays" && (wd === 0 || wd === 6)) continue;
    if (opts.kind === "weekly" && wd !== (opts.weekday ?? 1)) continue;
    const at = new Date(zonedTimeToUtcIso(day, h, min, opts.timezone));
    if (at.getTime() > opts.after.getTime()) return at;
  }
  return null;
}

/** Fill {today}, {tomorrow}, {weekday} so a template like "send {today}'s status" stays accurate. */
export function expandTemplate(command: string, now: Date, timezone: string): string {
  const today = zonedToday(now.toISOString(), timezone);
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return command
    .replaceAll("{today}", formatLongDate(ymdToIso(today)))
    .replaceAll("{tomorrow}", formatLongDate(ymdToIso(addDays(today, 1))))
    .replaceAll("{weekday}", days[weekdayOf(today)]!);
}

export function describeSchedule(kind: ScheduleKind, time: string | null, weekday: number | null): string {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  if (kind === "none" || !time) return "Manual";
  if (kind === "daily") return `Every day at ${time}`;
  if (kind === "weekdays") return `Weekdays at ${time}`;
  return `Every ${days[weekday ?? 1]} at ${time}`;
}

/** Ready-made presets shown in the template gallery. */
export const PRESET_TEMPLATES: { name: string; command: string; scheduleKind: ScheduleKind; scheduleTime: string | null; description: string }[] = [
  { name: "Daily status report", command: "Send my daily status report for {today} to my manager", scheduleKind: "weekdays", scheduleTime: "18:00", description: "A draft waits for you every weekday evening — add today's notes and send." },
  { name: "Sick leave", command: "@manager ku naalaiku leave mail anuppu, fever", scheduleKind: "none", scheduleTime: null, description: "One tap when you're unwell. Works in Tanglish, Hindi or English." },
  { name: "Running late", command: "Tell my manager I will be late today", scheduleKind: "none", scheduleTime: null, description: "A quick heads-up without typing it out." },
  { name: "Weekly update", command: "Send the weekly update for the week ending {today} to my manager", scheduleKind: "weekly", scheduleTime: "17:30", description: "Every Friday evening, ready for your edits." },
  { name: "Meeting request", command: "Ask my manager for a meeting tomorrow at 11am", scheduleKind: "none", scheduleTime: null, description: "Proposes a time; Fact-Lock checks the date." },
  { name: "Thank-you note", command: "Send a thank you mail to @name for their help", scheduleKind: "none", scheduleTime: null, description: "Replace @name with a contact." },
];
