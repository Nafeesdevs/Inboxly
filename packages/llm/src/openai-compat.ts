import { z } from "zod";
import { logger } from "@inboxly/shared";
import { PromptTasks, type StructuredRequest, type Tier } from "./base";
import { LlmUnavailableError, toGeminiSchema } from "./gemini";

/**
 * Provider for any OpenAI-compatible chat API. Preset for Groq (free tier, very fast),
 * and usable for Cerebras, OpenRouter, Together, etc. by changing the base URL.
 *
 * Structured output uses JSON mode with the schema described in the system prompt; the
 * result is always re-validated by Zod with one repair attempt (fail safe, never guess).
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
}

export interface ChatResponse {
  text: string | undefined;
  finishReason?: string;
}

/** The one HTTP call this provider needs. Swappable in tests (no network). */
export type ChatCall = (req: ChatRequest) => Promise<ChatResponse>;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export function fetchChatCall(baseUrl: string, apiKey: string): ChatCall {
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  return async (req) => {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: req.model,
          messages: req.messages,
          response_format: { type: "json_object" },
          // Reasoning models (gpt-oss) think before answering: keep it brief and leave room for the JSON.
          ...(/gpt-oss/.test(req.model) ? { reasoning_effort: "low", max_tokens: req.maxTokens + 1500 } : { max_tokens: req.maxTokens }),
          temperature: 0.3,
        }),
      });
    } catch (err) {
      // Network failure (DNS, reset, offline): treat like a temporary outage.
      throw new HttpError(503, `Could not reach the AI service (${(err as Error).message})`);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const retry = Number(res.headers.get("retry-after"));
      let message = body.slice(0, 500);
      try {
        message = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? message;
      } catch {
        /* keep raw text */
      }
      throw new HttpError(res.status, message || `HTTP ${res.status}`, Number.isFinite(retry) ? retry : undefined);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
    return { text: data.choices?.[0]?.message?.content, finishReason: data.choices?.[0]?.finish_reason };
  };
}

const TRANSIENT = new Set([429, 500, 502, 503, 504]);
export const OPENAI_COMPAT_TIMEOUT_MS = 20_000;

export interface OpenAICompatOptions {
  name: string;
  /** Human name used in messages, e.g. "Groq". */
  label: string;
  fastModel: string;
  strongModel: string;
  call: ChatCall;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

export class OpenAICompatTasks extends PromptTasks {
  readonly name: string;
  private readonly opts: Required<Omit<OpenAICompatOptions, "name">>;

  constructor(opts: OpenAICompatOptions) {
    super();
    this.name = opts.name;
    this.opts = {
      sleep: (ms) => new Promise<void>((r) => setTimeout(r, ms)),
      timeoutMs: OPENAI_COMPAT_TIMEOUT_MS,
      ...opts,
    };
  }

  private model(tier: Tier) {
    return tier === "fast" ? this.opts.fastModel : this.opts.strongModel;
  }

  private async timed(req: ChatRequest): Promise<ChatResponse> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new HttpError(504, `${this.opts.label} did not answer in time`)), this.opts.timeoutMs);
    });
    try {
      return await Promise.race([this.opts.call(req), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * One quick retry when busy (honouring a short Retry-After), then the other model —
   * on Groq each model has its own rate-limit pool, so switching usually succeeds at once.
   */
  private async callResilient(req: ChatRequest, tier: Tier): Promise<ChatResponse> {
    const other = this.model(tier === "fast" ? "strong" : "fast");
    const models = [...new Set([req.model, other])];
    let last: unknown;
    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await this.timed({ ...req, model });
        } catch (err) {
          last = err;
          const status = err instanceof HttpError ? err.status : undefined;
          const msg = String((err as Error)?.message ?? "");
          if (status === 401 || status === 403) throw new LlmUnavailableError(`The ${this.opts.label} API key was rejected. Check it in .env.`);
          if (status === 404 || (status === 400 && /model/i.test(msg) && /not (found|exist)|decommission/i.test(msg))) {
            throw new LlmUnavailableError(`${this.opts.label} model "${model}" is not available. Update the model name in .env.`);
          }
          if (status === 413) break; // request too large for this model's limit → try the other model
          if (!status || !TRANSIENT.has(status)) throw err;
          const wait = err instanceof HttpError && err.retryAfterSeconds && err.retryAfterSeconds <= 3 ? err.retryAfterSeconds * 1000 : 1000;
          logger.warn({ provider: this.name, status, attempt, model }, "llm: busy, retrying");
          if (attempt === 0) await this.opts.sleep(wait);
        }
      }
    }
    const status = last instanceof HttpError ? last.status : undefined;
    throw new LlmUnavailableError(
      status === 429
        ? `${this.opts.label}'s free-tier limit was reached for now. Try again in a minute.`
        : `${this.opts.label} is busy right now. Please try again in a minute.`,
    );
  }

  protected async structured<S extends z.ZodTypeAny>(req: StructuredRequest<S>): Promise<z.infer<S>> {
    // Compact schema (no length/pattern noise) keeps prompts small: free tiers limit tokens per minute.
    const schema = JSON.stringify(toGeminiSchema(z.toJSONSchema(req.schema, { target: "draft-7" })));
    const messages: ChatMessage[] = [
      {
        role: "system",
        content: `${req.system}\n\nRespond with ONLY a JSON object for "${req.toolName}" that matches this JSON schema:\n${schema}`,
      },
      { role: "user", content: req.user },
    ];

    // Fact-Lock's fact extraction is security-relevant: always use the larger model for it.
    const tier: Tier = req.toolName === "claims" ? "strong" : req.tier;
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = Date.now();
      const res = await this.callResilient({ model: this.model(tier), messages, maxTokens: req.maxTokens ?? 1800 }, tier);
      logger.debug({ provider: this.name, task: req.toolName, ms: Date.now() - started, attempt }, "llm call");
      const raw = (res.text ?? "").trim();
      let problem: string;
      try {
        const parsed = req.schema.safeParse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")));
        if (parsed.success) return parsed.data;
        problem = parsed.error.message;
      } catch {
        problem = res.finishReason === "length" ? "the JSON was cut off — be more concise" : "the response was not valid JSON";
      }
      messages.push({ role: "assistant", content: raw || "(empty)" });
      messages.push({ role: "user", content: `Invalid output: ${problem}. Return the corrected JSON object only.` });
    }
    throw new Error(`${req.toolName}: output failed validation twice`);
  }
}
