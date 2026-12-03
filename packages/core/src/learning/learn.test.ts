import { describe, expect, it } from "vitest";
import { analyzeEdit, deriveRules } from "./learn";
import { cosine, embedText } from "./embed";

const ai = "Dear Justin,\n\nI hope you are doing well. I would like to request leave on Monday.\n\nRegards,\nJhon";
const final = "Hi Justin,\n\nI would like to request leave on Monday.\n\nThanks,\nJhon";

describe("edit learning", () => {
  it("measures edits and finds removed phrases", () => {
    const a = analyzeEdit(ai, final);
    expect(a.editDistancePct).toBeGreaterThan(0);
    expect(a.removedPhrases.join(" ")).toMatch(/hope you are doing well/i);
    expect(a.aiSignoff).toBe("Regards,");
    expect(a.finalSignoff).toBe("Thanks,");
  });

  it("splits one diff chunk into clean phrases", () => {
    const a = analyzeEdit("Hi,\n\nLeave tomorrow.\n\nThank you for understanding.\n\nRegards,\nJhon", "Hi,\n\nLeave tomorrow.\n\nThanks,\nJhon");
    expect(a.removedPhrases).toContain("Thank you for understanding.");
    expect(a.removedPhrases.some((p) => /understanding.*Regards/.test(p))).toBe(false);
  });

  it("returns 0% for an untouched draft", () => {
    expect(analyzeEdit(ai, ai).editDistancePct).toBe(0);
  });

  it("only creates rules after a pattern repeats", () => {
    const once = deriveRules([analyzeEdit(ai, final)]);
    expect(once).toEqual([]);
    const twice = deriveRules([analyzeEdit(ai, final), analyzeEdit(ai, final)]);
    const texts = twice.map((r) => r.ruleText);
    expect(texts.some((t) => /Never write ".*hope you are doing well/i.test(t))).toBe(true);
    expect(texts).toContain('Sign off with "Thanks,"');
  });
});

describe("local embeddings", () => {
  it("places similar emails closer than unrelated ones", () => {
    const a = embedText("request leave tomorrow because of fever");
    const b = embedText("leave request for tomorrow, I have fever");
    const c = embedText("quarterly revenue report spreadsheet attached");
    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c));
  });
});
