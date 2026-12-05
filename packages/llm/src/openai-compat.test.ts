import { describe, expect, it } from "vitest";
import { ChainTasks } from "./chain";
import { LlmUnavailableError } from "./gemini";
import { MockTasks } from "./mock";
import { HttpError, OpenAICompatTasks, type ChatCall, type ChatRequest } from "./openai-compat";

const OK = { language: "ta-Latn", label: "Tanglish", codeMixed: true, confidence: 0.93 };

function groq(responses: Array<{ text?: string; finishReason?: string } | { status: number; message?: string; retryAfter?: number } | "hang">) {
  const calls: ChatRequest[] = [];
  const sleeps: number[] = [];
  const call: ChatCall = async (req) => {
    calls.push(structuredClone(req));
    const next = responses.shift();
    if (!next) throw new Error("no more scripted responses");
    if (next === "hang") return new Promise(() => undefined);
    if ("status" in next) throw new HttpError(next.status, next.message ?? `HTTP ${next.status}`, next.retryAfter);
    return { text: next.text, finishReason: next.finishReason };
  };
  const llm = new OpenAICompatTasks({
    name: "groq",
    label: "Groq",
    fastModel: "llama-3.1-8b-instant",
    strongModel: "llama-3.3-70b-versatile",
    call,
    sleep: async (ms) => void sleeps.push(ms),
    timeoutMs: 50,
  });
  return { llm, calls, sleeps };
}

describe("OpenAICompatTasks (Groq)", () => {
  it("sends JSON mode with the schema in the system prompt and validates the answer", async () => {
    const { llm, calls } = groq([{ text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("justin ku leave mail anupu")).resolves.toEqual(OK);
    expect(calls[0]!.model).toBe("llama-3.1-8b-instant");
    expect(calls[0]!.messages[0]!.role).toBe("system");
    expect(calls[0]!.messages[0]!.content).toMatch(/JSON schema/);
    expect(calls[0]!.messages[0]!.content).toContain('"confidence"');
    expect(calls[0]!.messages[1]).toEqual({ role: "user", content: "Command:\njustin ku leave mail anupu" });
  });

  it("repairs once with the validation error", async () => {
    const { llm, calls } = groq([{ text: '{"language":"x"}' }, { text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("x")).resolves.toEqual(OK);
    expect(calls[1]!.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  });

  it("runs Fact-Lock claim extraction on the larger model", async () => {
    const { llm, calls } = groq([{ text: JSON.stringify({ claims: [] }) }]);
    await llm
      .extractClaims({ nowIso: "2026-11-25T10:00:00+05:30", timezone: "Asia/Kolkata", sources: [], subject: "s", body: "b" } as never)
      .catch(() => undefined);
    expect(calls[0]!.model).toBe("llama-3.3-70b-versatile");
  });

  it("on a rate limit, retries once then switches to the other model's limit pool", async () => {
    const { llm, calls, sleeps } = groq([{ status: 429, retryAfter: 2 }, { status: 429 }, { text: JSON.stringify(OK) }]);
    await expect(llm.detectLanguage("x")).resolves.toEqual(OK);
    expect(calls.map((c) => c.model)).toEqual(["llama-3.1-8b-instant", "llama-3.1-8b-instant", "llama-3.3-70b-versatile"]);
    expect(sleeps).toEqual([2000]);
  });

  it("gives up quickly on a hanging call and reports it clearly", async () => {
    const { llm } = groq(["hang", "hang", "hang", "hang"]);
    await expect(llm.detectLanguage("x")).rejects.toThrow(/Groq is busy right now/);
  });

  it("explains a bad key and a retired model", async () => {
    await expect(groq([{ status: 401 }]).llm.detectLanguage("x")).rejects.toThrow(/API key was rejected/);
    await expect(groq([{ status: 404 }]).llm.detectLanguage("x")).rejects.toThrow(/is not available\. Update the model name/);
  });
});

describe("ChainTasks (fallback between providers)", () => {
  class Busy extends MockTasks {
    override readonly name = "busy";
    calls = 0;
    override async detectLanguage(): Promise<never> {
      this.calls++;
      throw new LlmUnavailableError("Groq is busy right now.");
    }
  }

  it("uses the next provider when the first is busy, then skips the busy one for a while", async () => {
    let now = 0;
    const busy = new Busy();
    const chain = new ChainTasks([busy, new MockTasks()], 60_000, () => now);
    await expect(chain.detectLanguage("naalaiku leave")).resolves.toMatchObject({ language: expect.any(String) });
    await chain.detectLanguage("naalaiku leave");
    expect(busy.calls).toBe(1); // cooling down: not asked again
    now = 61_000;
    await chain.detectLanguage("naalaiku leave");
    expect(busy.calls).toBe(2); // cool-down over: tried first again
    expect(chain.name).toBe("busy+mock");
  });

  it("moves on when a provider fails in any way, and reports it kindly if all fail", async () => {
    class Broken extends MockTasks {
      override readonly name = "broken";
      override async detectLanguage(): Promise<never> {
        throw new Error("schema bug");
      }
    }
    const chain = new ChainTasks([new Broken(), new MockTasks()]);
    await expect(chain.detectLanguage("hello there")).resolves.toBeDefined();
    const allBroken = new ChainTasks([new Broken(), new Broken()]);
    await expect(allBroken.detectLanguage("x")).rejects.toThrow(LlmUnavailableError);
  });

  it("reports the last provider's message when all are unavailable", async () => {
    const chain = new ChainTasks([new Busy(), new Busy()]);
    await expect(chain.detectLanguage("x")).rejects.toThrow(LlmUnavailableError);
  });
});
