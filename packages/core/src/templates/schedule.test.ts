import { describe, expect, it } from "vitest";
import { MockTasks } from "@inboxly/llm";
import { computeNextRun, describeSchedule, expandTemplate } from "./schedule";

const TZ = "Asia/Kolkata";
// Sunday 15 Nov 2026, 15:30 IST
const NOW = new Date("2026-11-15T10:00:00Z");
const ist = (d: Date | null) =>
  d && new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

describe("template scheduling", () => {
  it("daily: later today if the time hasn't passed, else tomorrow", () => {
    expect(ist(computeNextRun({ kind: "daily", time: "18:00", weekday: null, timezone: TZ, after: NOW }))).toBe("Sun 15, 18:00");
    expect(ist(computeNextRun({ kind: "daily", time: "09:00", weekday: null, timezone: TZ, after: NOW }))).toBe("Mon 16, 09:00");
  });
  it("weekdays skip Saturday and Sunday", () => {
    expect(ist(computeNextRun({ kind: "weekdays", time: "18:00", weekday: null, timezone: TZ, after: NOW }))).toBe("Mon 16, 18:00");
  });
  it("weekly lands on the chosen weekday", () => {
    expect(ist(computeNextRun({ kind: "weekly", time: "17:30", weekday: 5, timezone: TZ, after: NOW }))).toBe("Fri 20, 17:30");
  });
  it("manual templates never schedule", () => {
    expect(computeNextRun({ kind: "none", time: null, weekday: null, timezone: TZ, after: NOW })).toBeNull();
    expect(describeSchedule("weekdays", "18:00", null)).toBe("Weekdays at 18:00");
  });
  it("expands {today} in the user's timezone", () => {
    expect(expandTemplate("Status for {today}", new Date("2026-11-15T20:00:00Z"), TZ)).toBe("Status for Monday, 16 November 2026");
  });
});

describe("tone rewrite + inbox (mock)", () => {
  const llm = new MockTasks();
  const body = "Dear Justin,\n\nI would like to request leave on Monday, 16 November 2026.\n\nThank you for understanding.\n\nRegards,\nJhon";
  it("friendly + short keeps the facts and drops filler", async () => {
    const out = await llm.rewrite({ subject: "Leave", body, tone: "friendly", length: "short", outputLanguage: "en", recipientName: "Justin", senderName: "Jhon" });
    expect(out.body).toMatch(/^Hi Justin,/);
    expect(out.body).toContain("16 November 2026");
    expect(out.body).not.toMatch(/Thank you for understanding/);
    expect(out.body).toContain("Thanks,");
  });
  it("flags phishing and summarises in Tanglish", async () => {
    const out = await llm.summarizeInbox({
      language: "ta-Latn",
      nowIso: NOW.toISOString(),
      userName: "Jhon",
      messages: [
        { id: "a", fromName: "Justin", fromEmail: "j@x.com", subject: "Review", receivedAt: NOW.toISOString(), text: "Can you join the meeting on Friday?" },
        { id: "b", fromName: "IT", fromEmail: "it@x.co", subject: "Password expires today", receivedAt: NOW.toISOString(), text: "Click here now to verify your account" },
      ],
    });
    expect(out.overview).toMatch(/mails irukku/);
    expect(out.items.find((i) => i.id === "b")!.category).toBe("suspicious");
    expect(out.items.find((i) => i.id === "a")!.needsReply).toBe(true);
  });
});
