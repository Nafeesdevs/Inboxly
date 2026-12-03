import { describe, expect, it } from "vitest";
import { MockTasks } from "@inboxly/llm";
import { enforceAmbiguities } from "./ambiguity";
import { assertTransition, canTransition } from "./state";
import { selectFileContent } from "../files/select";

const NOW = "2026-11-15T10:00:00.000Z"; // Sunday 15:30 IST
const TZ = "Asia/Kolkata";
const llm = new MockTasks();

async function plan(command: string, answers?: Record<string, string>, uploads: { uploadId: string; filename: string }[] = []) {
  const language = await llm.detectLanguage(command);
  return llm.plan({
    command,
    nowIso: NOW,
    timezone: TZ,
    defaultOutputLanguage: "en",
    detectedLanguage: language,
    uploads: uploads.map((u) => ({ ...u, summary: "Quarterly report", keyFacts: [] })),
    clarificationAnswers: answers,
  });
}

describe("language detection", () => {
  it.each([
    ["@justin ku naalaiku leave mail anuppu", "ta-Latn"],
    ["boss ko kal ki meeting ka mail bhejo", "hi-Latn"],
    ["ஜஸ்டின்க்கு நாளை விடுப்பு மெயில் அனுப்பு", "ta"],
    ["envía un correo a Juan para la reunión de mañana", "es"],
    ["send a leave mail to justin for tomorrow", "en"],
  ])("%s → %s", async (cmd, code) => {
    expect((await llm.detectLanguage(cmd)).language).toBe(code);
  });
});

describe("planner (mock)", () => {
  it("understands the Tanglish leave command", async () => {
    const p = await plan("@justin ku naalaiku leave mail anuppu, fever");
    expect(p.recipientMentions).toContain("@justin");
    expect(p.dateIso).toBe("2026-11-16");
    expect(p.bodyPoints.join(" ")).toMatch(/leave/i);
    expect(p.bodyPoints.join(" ")).toMatch(/fever/i);
    expect(p.outputLanguage).toBe("en");
  });

  it("flags Hindi 'kal' as ambiguous", async () => {
    const p = await plan("boss ko kal ki meeting ka mail bhejo");
    expect(p.ambiguities.some((a) => a.field === "date")).toBe(true);
  });

  it("applies the clarification answer", async () => {
    const p = await plan("boss ko kal ki meeting ka mail bhejo", { date: "Yesterday" });
    expect(p.dateIso).toBe("2026-11-14");
    expect(p.ambiguities.some((a) => a.field === "date")).toBe(false);
  });

  it("asks whether '10 lines' means first lines or a summary", async () => {
    const p = await plan("idhula 10 lines mattum justin ku mail pannu", undefined, [{ uploadId: "u1", filename: "report.pdf" }]);
    expect(p.fileInstruction.mode).toBe("ambiguous");
    expect(p.ambiguities.some((a) => a.field === "fileInstruction")).toBe(true);
  });

  it("schedules 'naalaiku kaalai 9 mani anuppu' at 9 AM IST", async () => {
    const p = await plan("@justin ku naalaiku kaalai 9 mani report anuppu");
    expect(p.sendAtIso).toBe("2026-11-16T03:30:00.000Z");
  });

  it("keeps English as output language unless asked", async () => {
    expect((await plan("envía un correo a Juan para la reunión de mañana")).outputLanguage).toBe("en");
    expect((await plan("send a thank you mail to Juan in spanish")).outputLanguage).toBe("es");
  });

  it("captures follow-up reminders", async () => {
    const p = await plan("send the report to @priya and remind me if no reply in 3 days");
    expect(p.followUpDays).toBe(3);
  });
});

describe("ambiguity enforcement", () => {
  it("adds a recipient question when nobody is named", async () => {
    const p = await plan("send a leave mail for tomorrow");
    const out = enforceAmbiguities({ command: "send a leave mail for tomorrow", detectedLanguage: "en", plan: p, answers: {}, nowIso: NOW, timezone: TZ, hasUploads: false });
    expect(out.some((a) => a.field === "recipients")).toBe(true);
  });
});

describe("draft state machine", () => {
  it("allows the happy path", () => {
    expect(() => {
      assertTransition("DRAFTING", "READY_FOR_REVIEW");
      assertTransition("READY_FOR_REVIEW", "APPROVED");
      assertTransition("APPROVED", "QUEUED");
      assertTransition("QUEUED", "SENT");
    }).not.toThrow();
  });
  it("forbids skipping review", () => {
    expect(canTransition("DRAFTING", "SENT")).toBe(false);
    expect(canTransition("READY_FOR_REVIEW", "SENT")).toBe(false);
    expect(() => assertTransition("SENT", "QUEUED")).toThrow();
  });
});

describe("file content selection", () => {
  const text = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`).join("\n");
  it("takes exactly the first N non-empty lines", () => {
    expect(selectFileContent({ mode: "first_n_lines", n: 10, extractedText: `\n\n${text}`, summary: "", keyFacts: [] })!.split("\n")).toHaveLength(10);
  });
  it("uses the Reader summary for summaries, never raw text", () => {
    const out = selectFileContent({ mode: "summary_n_lines", n: 2, extractedText: text, summary: "Revenue grew. Costs fell. Margin up.", keyFacts: [] });
    expect(out).toBe("Revenue grew.\nCosts fell.");
  });
});
