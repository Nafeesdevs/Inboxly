import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./crypto";
import { dateSurfaceForms, formatLongDate, zonedTimeToUtcIso, zonedToday } from "./dates";

describe("token encryption", () => {
  it("round-trips and uses a fresh IV every time", () => {
    const a = encryptSecret("ya29.secret-token");
    const b = encryptSecret("ya29.secret-token");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("ya29.secret-token");
  });
  it("detects tampering (GCM auth tag)", () => {
    const enc = encryptSecret("token");
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });
});

describe("timezone dates", () => {
  it("computes 'today' in the user's timezone, not UTC", () => {
    // 20:00 UTC on the 15th is already the 16th in India
    expect(zonedToday("2026-11-15T20:00:00Z", "Asia/Kolkata")).toEqual({ y: 2026, m: 11, d: 16 });
  });
  it("converts wall-clock IST to UTC", () => {
    expect(zonedTimeToUtcIso({ y: 2026, m: 11, d: 16 }, 9, 0, "Asia/Kolkata")).toBe("2026-11-16T03:30:00.000Z");
  });
  it("formats and lists surface forms", () => {
    expect(formatLongDate("2026-11-16")).toBe("Monday, 16 November 2026");
    expect(dateSurfaceForms("2026-11-16")).toContain("16 november");
  });
});
