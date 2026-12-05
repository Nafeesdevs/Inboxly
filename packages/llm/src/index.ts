import { env, logger } from "@inboxly/shared";
import { AnthropicTasks } from "./anthropic";
import { ChainTasks } from "./chain";
import { GeminiTasks } from "./gemini";
import { fetchChatCall, OpenAICompatTasks } from "./openai-compat";
import { MockTasks } from "./mock";
import type { LlmTasks } from "./types";

export * from "./schemas";
export * from "./types";
export * from "./lexicon";
export { MockTasks, looksLikeInjection, INJECTION_PATTERNS } from "./mock";
export { AnthropicTasks } from "./anthropic";
export { GeminiTasks, LlmUnavailableError, type GeminiCall } from "./gemini";
export { wrapUntrusted } from "./prompts";
export { formatEmailBody } from "./format";
export { OpenAICompatTasks, HttpError, type ChatCall } from "./openai-compat";
export { ChainTasks } from "./chain";

let instance: LlmTasks | undefined;

function makeProvider(name: string): LlmTasks {
  const e = env();
  switch (name) {
    case "anthropic":
      return new AnthropicTasks();
    case "gemini":
      return new GeminiTasks();
    case "groq":
      if (!e.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set (free key at console.groq.com/keys, or use LLM_PROVIDER=mock)");
      return new OpenAICompatTasks({
        name: "groq",
        label: "Groq",
        fastModel: e.GROQ_FAST_MODEL,
        strongModel: e.GROQ_STRONG_MODEL,
        call: fetchChatCall(e.GROQ_BASE_URL, e.GROQ_API_KEY),
      });
    case "openai_compat": {
      const { OPENAI_COMPAT_BASE_URL: url, OPENAI_COMPAT_API_KEY: key, OPENAI_COMPAT_FAST_MODEL: fast, OPENAI_COMPAT_STRONG_MODEL: strong } = e;
      if (!url || !key || !(fast || strong)) throw new Error("Set OPENAI_COMPAT_BASE_URL, OPENAI_COMPAT_API_KEY and a model for LLM_PROVIDER=openai_compat");
      return new OpenAICompatTasks({ name: "openai_compat", label: "The AI provider", fastModel: fast ?? strong!, strongModel: strong ?? fast!, call: fetchChatCall(url, key) });
    }
    default:
      return new MockTasks();
  }
}

/**
 * Returns the configured LLM. LLM_PROVIDER can list several providers ("groq,gemini"):
 * if the first is busy or rate-limited, the next answers automatically.
 */
export function getLlm(): LlmTasks {
  if (!instance) {
    const providers: LlmTasks[] = [];
    for (const name of env().LLM_PROVIDER) {
      try {
        providers.push(makeProvider(name));
      } catch (err) {
        // A missing key shouldn't take the whole app down: skip that provider and say why.
        logger.error({ provider: name, msg: (err as Error).message }, "llm: provider not configured, skipping it");
      }
    }
    // The demo must always answer: the offline drafter is the last resort there.
    if (env().DEMO_MODE && !providers.some((p) => p.name === "mock")) providers.push(new MockTasks());
    if (!providers.length) {
      logger.error("llm: no AI provider is configured; using the offline drafter");
      providers.push(new MockTasks());
    }
    instance = providers.length === 1 ? providers[0]! : new ChainTasks(providers);
  }
  return instance;
}

/** Test/eval helper to inject a specific implementation. */
export function setLlm(llm: LlmTasks | undefined): void {
  instance = llm;
}
