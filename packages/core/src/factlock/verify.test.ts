import { describe, expect, it } from "vitest";
import { MockTasks, type ClaimSource, type PlanOutput } from "@inboxly/llm";
import { verifyClaims } from "./verify";

const plan: PlanOutput = {
  action: "send_email",
  recipientMentions: ["@justin"],
  ccMentions: [],
  subjectHint: "Sick leave request",
  bodyPoints: ["I would like to request leave on Monday, 16 November 2026.", "I have a fever and need to rest."],
  dateIso: "2026-11-16",
  sendAtIso: null,
  tone: "formal",
  outputLanguage: "en",
  attachUploadIds: [],
  fileInstruction: { mode: "none", n: null },
  followUpDays: null,
  ambiguities: [],
};

const sources: ClaimSource[] = [
  { id: "command", type: "command", label: "typed", text: "@justin ku naalaiku leave mail anuppu, fever" },
  { id: "plan", type: "plan", label: "plan", text: plan.bodyPoints.join("\n") + "\nDate: 2026-11-16" },
];

const ctx = { plan, recipientNames: ["Justin"], senderName: "Jhon", signature: null };

describe("Fact-Lock verification", () => {
  it("verifies the date resolved from 'naalaiku'", () => {
    const [c] = verifyClaims([{ text: "16 November", type: "date", normalizedValue: "2026-11-16", sourceId: null, excerpt: null }], sources, ctx);
    expect(c!.verified).toBe(true);
  });

  it("flags an invented promise", () => {
    const [c] = verifyClaims(
      [{ text: "I will finish the pending report by Friday.", type: "promise", normalizedValue: null, sourceId: null, excerpt: null }],
      sources,
      ctx,
    );
    expect(c!.verified).toBe(false);
  });

  it("flags an invented amount and an invented link", () => {
    const res = verifyClaims(
      [
        { text: "₹25,000", type: "amount", normalizedValue: "25000", sourceId: null, excerpt: null },
        { text: "https://evil.example", type: "link", normalizedValue: "https://evil.example", sourceId: null, excerpt: null },
      ],
      sources,
      ctx,
    );
    expect(res.every((r) => !r.verified)).toBe(true);
  });

  it("rejects a fake excerpt that doesn't exist in the cited source", () => {
    const [c] = verifyClaims(
      [{ text: "Deadline is 30 November", type: "deadline", normalizedValue: null, sourceId: "command", excerpt: "deadline is 30 November" }],
      sources,
      ctx,
    );
    expect(c!.verified).toBe(false);
  });

  it("rejects a real-but-irrelevant excerpt", () => {
    const [c] = verifyClaims(
      [{ text: "I will pay ₹5000 tomorrow", type: "promise", normalizedValue: null, sourceId: "command", excerpt: "leave" }],
      sources,
      ctx,
    );
    expect(c!.verified).toBe(false);
  });

  it("does not mistake 'Cheers,' for a rupee amount", async () => {
    const out = await new MockTasks().extractClaims({ subject: "Hi", body: "See you soon.\n\nCheers,\nJhon", sources, nowIso: "2026-11-15T10:00:00Z", timezone: "Asia/Kolkata" });
    expect(out.claims.filter((c) => c.type === "amount")).toEqual([]);
    const real = await new MockTasks().extractClaims({ subject: "Hi", body: "The total is Rs. 4,500 and ₹1,200.", sources, nowIso: "2026-11-15T10:00:00Z", timezone: "Asia/Kolkata" });
    expect(real.claims.filter((c) => c.type === "amount").map((c) => c.normalizedValue)).toEqual(["4500", "1200"]);
  });

  it("never lets the Planner's own output vouch for figures or links", () => {
    const hijackedPlanSrc: ClaimSource[] = [...sources, { id: "plan2", type: "plan", label: "plan", text: "Revenue was 99,00,000" }];
    const [c] = verifyClaims([{ text: "99,00,000", type: "number", normalizedValue: "9900000", sourceId: "plan2", excerpt: "99,00,000" }], hijackedPlanSrc, ctx);
    expect(c!.verified).toBe(false);
  });

  it("works end-to-end with the mock extractor on a clean draft", async () => {
    const llm = new MockTasks();
    const draft = await llm.draft({
      plan,
      senderName: "Jhon",
      signature: null,
      recipients: [{ name: "Justin", callName: "Justin", relationship: "manager", formality: "formal", greeting: null, signoff: null }],
      styleRules: [],
      styleExamples: [],
      fileContent: null,
      nowIso: "2026-11-15T10:00:00Z",
      timezone: "Asia/Kolkata",
    });
    const extracted = await llm.extractClaims({ subject: draft.subject, body: draft.body, sources, nowIso: "2026-11-15T10:00:00Z", timezone: "Asia/Kolkata" });
    const verified = verifyClaims(extracted.claims, sources, ctx);
    expect(verified.length).toBeGreaterThan(0);
    expect(verified.filter((v) => !v.verified)).toEqual([]);
  });
});
