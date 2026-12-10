import { describe, expect, it } from "vitest";
import { calendarFor, fixWeekdays } from "./base";

describe("dates the AI writes", () => {
  const now = "2026-12-09T15:30:00.000Z"; // Wednesday, 9 December 2026

  it("corrects a wrong weekday next to a date", () => {
    expect(fixWeekdays("leave for tomorrow, Friday, 10 December, as I", now)).toBe("leave for tomorrow, Thursday, 10 December, as I");
    expect(fixWeekdays("moved to Friday, 15 December.", now)).toBe("moved to Tuesday, 15 December.");
  });

  it("leaves correct dates and other text alone", () => {
    const ok = "See you on Thursday, 10 December 2026 and Friday 11 December.";
    expect(fixWeekdays(ok, now)).toBe(ok);
  });

  it("uses next year for dates that have already passed", () => {
    expect(fixWeekdays("on Monday, 5 January", now)).toBe("on Tuesday, 5 January");
  });

  it("gives the model a calendar with real weekdays", () => {
    const cal = calendarFor(now, "Asia/Kolkata");
    expect(cal).toContain("2026-12-10 = Thursday, 10 December 2026 (tomorrow)");
    expect(cal).toContain("2026-12-11 = Friday, 11 December 2026");
  });
});
