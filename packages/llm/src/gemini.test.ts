import { describe, expect, it } from "vitest";
import { z } from "zod";
import { GeminiTasks, LlmUnavailableError, toGeminiSchema, type GeminiCall } from "./gemini";
import * as Schemas from "./schemas";

const OK = { language: "ta-Latn", label: "Tanglish", codeMixed: true, confidence: 0.93 };

/** Builds a fake Gemini API from a list of scripted responses (or errors). */
function scripted(responses: Array<{ text?: string; finishReason?: string } | { status: number; message?: string } | "hang">, timeoutMs = 50) {
  const calls: Parameters<GeminiCall>[0][] = [];
  const call: GeminiCall = async (req) => {
    calls.push(structuredClone(req));
    const next = responses.shift();
    if (!next) throw new Error("no more scripted responses");
    if (next === "hang") return new Promise(() => undefined);
    if ("status" in next) throw Object.assign(new Error(next.message ?? `HTTP ${next.status}`), { status: next.status });
    return { text: next.text, finishReason: next.finishReason };
  };
  const sleeps: number[] = [];
  const llm = new GeminiTasks({ call, sleep: async (ms) => void sleeps.push(ms), timeoutMs });
  return { llm, calls, sleeps };
}

describe("GeminiTasks", () => {
  it("returns schema-valid JSON and sends a clean JSON schema + system prompt", async () => {
    const { llm, calls } = scripted([{ text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("justin ku leave mail anupu")).resolves.toEqual(OK);
    expect(calls).toHaveLength(1);
    const req = calls[0]!;
    expect(req.model).toBe("gemini-3.5-flash-lite"); // fast tier default
    expect(req.jsonSchema?.$schema).toBeUndefined();
    expect(req.jsonSchema).toMatchObject({ type: "object", required: expect.arrayContaining(["language", "confidence"]) });
    expect(req.system).toContain("JSON");
    expect(req.turns).toEqual([{ role: "user", text: "Command:\njustin ku leave mail anupu" }]);
  });

  it("repairs once: feeds the validation error back, then accepts the fixed output", async () => {
    const { llm, calls } = scripted([{ text: JSON.stringify({ ...OK, confidence: 7 }) }, { text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("x")).resolves.toEqual(OK);
    expect(calls).toHaveLength(2);
    const turns = calls[1]!.turns;
    expect(turns.map((t) => t.role)).toEqual(["user", "model", "user"]);
    expect(turns[2]!.text).toMatch(/Invalid output/);
  });

  it("accepts JSON wrapped in markdown fences", async () => {
    const { llm } = scripted([{ text: "```json\n" + JSON.stringify(OK) + "\n```" }]);
    await expect(llm.detectLanguage("x")).resolves.toEqual(OK);
  });

  it("explains truncated output in the repair turn", async () => {
    const { llm, calls } = scripted([{ text: '{"language":"ta', finishReason: "MAX_TOKENS" }, { text: JSON.stringify(OK) }]);
    await llm.detectLanguage("x");
    expect(calls[1]!.turns[2]!.text).toMatch(/cut off/);
  });

  it("fails safe after two invalid outputs (never guesses)", async () => {
    const { llm } = scripted([{ text: "not json" }, { text: "{}" }]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/failed validation twice/);
  });

  it("retries once quickly when Gemini is busy, then succeeds", async () => {
    const { llm, sleeps } = scripted([{ status: 503 }, { text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("x")).resolves.toEqual(OK);
    expect(sleeps).toEqual([1500]);
  });

  it("falls back to the fast model when the strong model is busy", async () => {
    const rewritten = { subject: "Deadline moved", body: "Hi,\n\nThe deadline is now 30 November.\n\nThanks" };
    const { llm, calls } = scripted([{ status: 503 }, { status: 503 }, { text: JSON.stringify(rewritten) }]);
    await llm
      .rewrite({ subject: "s", body: "b", tone: "neutral", length: "normal", outputLanguage: "en", recipientName: null, senderName: "Jhon" } as never)
      .catch(() => undefined);
    expect(calls.map((c) => c.model)).toEqual(["gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  });

  it("gives up on a call that hangs, instead of waiting forever", async () => {
    const { llm } = scripted(["hang", "hang"]);
    const started = Date.now();
    await expect(llm.detectLanguage("x")).rejects.toThrow(LlmUnavailableError);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("shows a clear message when Gemini stays busy", async () => {
    const { llm } = scripted([{ status: 503 }, { status: 503 }]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/Gemini is busy right now/);
  });

  it("gives a clear message when the free-tier limit is exhausted", async () => {
    const { llm } = scripted([{ status: 429 }, { status: 429 }]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/free-tier limit.*LLM_PROVIDER=mock/);
  });

  it("retries without the schema if Gemini rejects the schema format", async () => {
    const { llm, calls } = scripted([{ status: 400, message: "Invalid JSON payload received. Unknown name in response_json_schema" }, { text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("x")).resolves.toEqual(OK);
    expect(calls[0]!.jsonSchema).toBeDefined();
    expect(calls[1]!.jsonSchema).toBeUndefined();
    expect(calls[1]!.system).toContain('"confidence"'); // schema still described in the prompt
  });

  it("explains a wrong model name", async () => {
    const { llm } = scripted([{ status: 404 }]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/model "gemini-3.5-flash-lite" was not found/);
  });

  it("explains a rejected API key", async () => {
    const { llm } = scripted([{ status: 400, message: "API key not valid. Please pass a valid API key." }]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/API key was rejected/);
  });

  it("does not retry other errors (e.g. a bad API key)", async () => {
    const { llm, sleeps } = scripted([{ status: 400 }]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/HTTP 400/);
    expect(sleeps).toEqual([]);
  });

  it("uses the strong model for drafting", async () => {
    const draft = { subject: "Leave request", body: "Hi Justin,\n\nI'm unwell today.\n\nThanks", language: "en", notes: [] };
    const { llm, calls } = scripted([{ text: JSON.stringify(draft) }, { text: JSON.stringify(draft) }]);
    await llm
      .draft({
        nowIso: "2026-11-25T10:00:00+05:30",
        timezone: "Asia/Kolkata",
        senderName: "Jhon",
        signature: null,
        recipients: [],
        plan: {} as never,
        styleRules: [],
        styleExamples: [],
        fileContent: null,
      } as never)
      .catch(() => undefined); // schema details of DraftSchema don't matter here
    expect(calls[0]!.model).toBe("gemini-3.8-flash");
  });

  it("requires an API key when no fake client is given", () => {
    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      expect(() => new GeminiTasks()).toThrow(/GEMINI_API_KEY/);
    } finally {
      if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
    }
  });
});

describe("toGeminiSchema", () => {
  const SUPPORTED = new Set(["type", "properties", "required", "additionalProperties", "items", "prefixItems", "minItems", "maxItems", "enum", "format", "minimum", "maximum", "title", "description", "anyOf"]);
  const keywords = (node: unknown, acc = new Set<string>()): Set<string> => {
    if (Array.isArray(node)) node.forEach((n) => keywords(n, acc));
    else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        acc.add(k);
        if (k === "properties") Object.values(v as object).forEach((p) => keywords(p, acc));
        else if (k !== "enum" && k !== "required") keywords(v, acc);
      }
    }
    return acc;
  };
  const all = Object.entries(Schemas).filter(([n, v]) => n.endsWith("Schema") && v instanceof z.ZodType) as [string, z.ZodType][];

  it.each(all)("%s only uses Gemini-supported keywords", (_name, schema) => {
    const out = toGeminiSchema(z.toJSONSchema(schema, { target: "draft-7" }));
    const unsupported = [...keywords(out)].filter((k) => !SUPPORTED.has(k));
    expect(unsupported).toEqual([]);
  });

  it("turns nullable fields into type lists and exclusiveMinimum into minimum", () => {
    const out = toGeminiSchema(z.toJSONSchema(z.object({ d: z.string().regex(/^x$/).nullable(), n: z.number().int().positive().max(60).nullable() }), { target: "draft-7" }));
    const props = out.properties as Record<string, Record<string, unknown>>;
    expect(props.d).toEqual({ type: ["string", "null"] });
    expect(props.n).toEqual({ type: ["integer", "null"], minimum: 1, maximum: 60 });
  });
});
