import { describe, expect, it } from "vitest";
import { formatEmailBody } from "./format";

describe("formatEmailBody", () => {
  it("lays out the one-line email Gemini actually returned", () => {
    const out = formatEmailBody("Dear test_manager, Please be informed about the meeting scheduled for next Monday, 30 November. Regards, Nurul");
    expect(out).toBe("Dear test_manager,\n\nPlease be informed about the meeting scheduled for next Monday, 30 November.\n\nRegards,\nNurul");
  });

  it("splits a longer one-line email into short paragraphs", () => {
    const out = formatEmailBody(
      "Hi Justin, I am writing to request leave for tomorrow, 26 November, as I am unwell with a fever. I wanted to let you know in advance so you can plan accordingly. Please let me know if you need anything from me. Thank you for your understanding. Thanks, Jhon",
    );
    expect(out.split("\n\n")).toEqual([
      "Hi Justin,",
      "I am writing to request leave for tomorrow, 26 November, as I am unwell with a fever. I wanted to let you know in advance so you can plan accordingly.",
      "Please let me know if you need anything from me. Thank you for your understanding.",
      "Thanks,\nJhon",
    ]);
  });

  it("keeps every word (only whitespace changes)", () => {
    const input = "Hello Priya, The invoice total is ₹48,500 and payment is due on Friday. Best regards, Arun Kumar";
    const words = (s: string) => s.split(/\s+/).filter(Boolean);
    expect(words(formatEmailBody(input))).toEqual(words(input));
  });

  it("leaves an already formatted email alone (just tidies extra blank lines)", () => {
    const body = "Hi Justin,\n\n\n\nThe report is attached.  \n\nThanks,\nJhon";
    expect(formatEmailBody(body)).toBe("Hi Justin,\n\nThe report is attached.\n\nThanks,\nJhon");
  });

  it("does not mistake a sentence for a sign-off", () => {
    const out = formatEmailBody("Hi team, Thanks, everyone, for the great work this week. We shipped the release on time.");
    expect(out).toBe("Hi team,\n\nThanks, everyone, for the great work this week. We shipped the release on time.");
  });

  it("handles text with no greeting or sign-off", () => {
    expect(formatEmailBody("Meeting moved to 3 PM.")).toBe("Meeting moved to 3 PM.");
    expect(formatEmailBody("   ")).toBe("");
  });
});
