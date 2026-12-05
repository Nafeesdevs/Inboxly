import { logger } from "@inboxly/shared";
import { LlmUnavailableError } from "./gemini";
import type { LlmTasks } from "./types";

/**
 * Tries providers in order (e.g. Groq, then Gemini). When one is busy, rate-limited or
 * times out (LlmUnavailableError), the next one answers instead, and the busy provider
 * is skipped for a short cool-down so later calls don't wait on it again.
 * Any other provider error (network failure, unusable output) also moves on to the next
 * provider. If every provider fails, the caller gets a friendly LlmUnavailableError.
 */
export class ChainTasks implements LlmTasks {
  readonly name: string;
  private coolUntil = new Map<string, number>();

  constructor(
    private readonly providers: LlmTasks[],
    private readonly coolDownMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {
    if (providers.length === 0) throw new Error("ChainTasks needs at least one provider");
    this.name = providers.map((p) => p.name).join("+");
  }

  private async run<T>(task: string, fn: (p: LlmTasks) => Promise<T>): Promise<T> {
    const ready = this.providers.filter((p) => (this.coolUntil.get(p.name) ?? 0) <= this.now());
    const order = ready.length ? ready : this.providers; // everyone cooling down → try them all anyway
    let lastErr: unknown;
    for (const p of order) {
      try {
        return await fn(p);
      } catch (err) {
        lastErr = err;
        if (err instanceof LlmUnavailableError) this.coolUntil.set(p.name, this.now() + this.coolDownMs);
        logger.warn({ task, provider: p.name, msg: (err as Error).message }, "llm: provider failed, trying next");
      }
    }
    if (lastErr instanceof LlmUnavailableError) throw lastErr;
    logger.error({ task, msg: (lastErr as Error | undefined)?.message }, "llm: every provider failed");
    throw new LlmUnavailableError("The AI couldn't finish this one. Please try again in a moment.");
  }

  detectLanguage: LlmTasks["detectLanguage"] = (...a) => this.run("detectLanguage", (p) => p.detectLanguage(...a));
  readDocument: LlmTasks["readDocument"] = (...a) => this.run("readDocument", (p) => p.readDocument(...a));
  plan: LlmTasks["plan"] = (...a) => this.run("plan", (p) => p.plan(...a));
  draft: LlmTasks["draft"] = (...a) => this.run("draft", (p) => p.draft(...a));
  extractClaims: LlmTasks["extractClaims"] = (...a) => this.run("extractClaims", (p) => p.extractClaims(...a));
  rewrite: LlmTasks["rewrite"] = (...a) => this.run("rewrite", (p) => p.rewrite(...a));
  summarizeInbox: LlmTasks["summarizeInbox"] = (...a) => this.run("summarizeInbox", (p) => p.summarizeInbox(...a));
  suggestReplies: LlmTasks["suggestReplies"] = (...a) => this.run("suggestReplies", (p) => p.suggestReplies(...a));
}
