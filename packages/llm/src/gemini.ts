import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { env, logger } from "@inboxly/shared";
import { PromptTasks, type StructuredRequest, type Tier } from "./base";

/** One turn of the conversation sent to Gemini. */
export interface GeminiTurn {
  role: "user" | "model";
  text: string;
}

/** The single call GeminiTasks needs. Swappable in tests so no network is required. */
export type GeminiCall = (req: {
  model: string;
  system: string;
  turns: GeminiTurn[];
  /** Omitted on the fallback path when Gemini rejects the schema itself. */
  jsonSchema?: Record<string, unknown>;
  maxOutputTokens: number;
}) => Promise<{ text: string | undefined; finishReason?: string }>;

/** Busy / rate-limited / timed out: worth one quick retry, then the backup model. */
const TRANSIENT = new Set([429, 500, 503, 504]);
const RETRY_DELAY_MS = 1_500;
/** Never wait longer than this for one Gemini call (free tier can hang when overloaded). */
export const GEMINI_CALL_TIMEOUT_MS = 25_000;

/** Shown to the user instead of "Something went wrong" (the web layer maps it to HTTP 503). */
export class LlmUnavailableError extends Error {
  override readonly name = "LlmUnavailableError";
  readonly status = 503;
}

const statusOf = (err: unknown): number | undefined =>
  err instanceof ApiError ? err.status : typeof (err as { status?: unknown })?.status === "number" ? (err as { status: number }).status : undefined;

/** Real call through Google's official SDK (Gemini Developer API / AI Studio key). */
function sdkCall(apiKey: string): GeminiCall {
  const ai = new GoogleGenAI({ apiKey });
  return async (req) => {
    const res = await ai.models.generateContent({
      model: req.model,
      contents: req.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      config: {
        systemInstruction: req.system,
        responseMimeType: "application/json",
        ...(req.jsonSchema ? { responseJsonSchema: req.jsonSchema } : {}),
        maxOutputTokens: req.maxOutputTokens,
      },
    });
    return { text: res.text, finishReason: res.candidates?.[0]?.finishReason };
  };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Gemini implementation. Structured output via `responseJsonSchema` generated from the
 * same Zod schemas Claude uses; the result is always re-validated by Zod. One repair
 * attempt on invalid output, then a hard error (fail safe, never guess).
 *
 * Gemini has a free tier, which makes it the zero-cost way to run Inboxly with a real
 * model. Free-tier limits are low, so 429s are retried briefly and then reported clearly.
 */
export class GeminiTasks extends PromptTasks {
  readonly name = "gemini";
  private call: GeminiCall;
  private sleep: (ms: number) => Promise<void>;
  private timeoutMs: number;

  constructor(opts: { apiKey?: string; call?: GeminiCall; sleep?: (ms: number) => Promise<void>; timeoutMs?: number } = {}) {
    super();
    if (opts.call) this.call = opts.call;
    else {
      const apiKey = opts.apiKey ?? env().GEMINI_API_KEY;
      if (!apiKey) throw new Error("GEMINI_API_KEY is not set (get a free key at aistudio.google.com, or use LLM_PROVIDER=mock)");
      this.call = sdkCall(apiKey);
    }
    this.sleep = opts.sleep ?? sleep;
    this.timeoutMs = opts.timeoutMs ?? GEMINI_CALL_TIMEOUT_MS;
  }

  private model(tier: Tier): string {
    return tier === "fast" ? env().GEMINI_FAST_MODEL : env().GEMINI_STRONG_MODEL;
  }

  /** One call with a hard time limit. */
  private async timed(req: Parameters<GeminiCall>[0]) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(`Gemini did not answer within ${GEMINI_CALL_TIMEOUT_MS / 1000}s`), { status: 504 })), this.timeoutMs);
    });
    try {
      return await Promise.race([this.call(req), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Resilient call: one quick retry when busy, then the backup (fast) model, and if Gemini
   * rejects the response schema itself, one retry in plain JSON mode (Zod still validates).
   * Errors the user can act on become LlmUnavailableError with a clear message.
   */
  private async callResilient(req: Parameters<GeminiCall>[0], tier: Tier) {
    const models = [...new Set([req.model, ...(tier === "strong" ? [this.model("fast")] : [])])];
    let schemaDropped = false;
    let last: unknown;

    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await this.timed({ ...req, model, ...(schemaDropped ? { jsonSchema: undefined } : {}) });
        } catch (err) {
          last = err;
          const status = statusOf(err);
          const msg = String((err as Error)?.message ?? "");
          if (status === 400 && !schemaDropped && /schema|response_?json|invalid json payload/i.test(msg)) {
            logger.warn({ model, msg: msg.slice(0, 200) }, "gemini: schema rejected, retrying in plain JSON mode");
            schemaDropped = true;
            attempt--; // doesn't count as a busy retry
            continue;
          }
          if (status === 404) throw new LlmUnavailableError(`Gemini model "${model}" was not found. Check GEMINI_FAST_MODEL / GEMINI_STRONG_MODEL in .env.`);
          if (status === 400 && /api key/i.test(msg)) throw new LlmUnavailableError("The Gemini API key was rejected. Check GEMINI_API_KEY in .env.");
          if (status === 403) throw new LlmUnavailableError("This Gemini API key isn't allowed to use the model. Check the key in Google AI Studio.");
          if (!status || !TRANSIENT.has(status)) throw err;
          logger.warn({ status, attempt, model }, "gemini: busy, retrying");
          if (attempt === 0) await this.sleep(RETRY_DELAY_MS);
        }
      }
      if (models.length > 1 && model !== models[models.length - 1]) logger.warn({ from: model, to: models[models.length - 1] }, "gemini: switching to backup model");
    }

    const status = statusOf(last);
    if (status === 429) {
      throw new LlmUnavailableError("Gemini's free-tier limit was reached. Wait a minute and try again, or set LLM_PROVIDER=mock for unlimited offline use.");
    }
    throw new LlmUnavailableError("Gemini is busy right now (Google reports high demand). Please try again in a minute.");
  }

  protected async structured<S extends z.ZodTypeAny>(req: StructuredRequest<S>): Promise<z.infer<S>> {
    const jsonSchema = toGeminiSchema(z.toJSONSchema(req.schema, { target: "draft-7" }));

    const system = `${req.system}\n\nRespond with a single JSON object for "${req.toolName}" matching this JSON schema. No prose, no markdown.\n${JSON.stringify(jsonSchema)}`;
    const turns: GeminiTurn[] = [{ role: "user", text: req.user }];

    for (let attempt = 0; attempt < 2; attempt++) {
      const started = Date.now();
      const model = this.model(req.tier);
      // Headroom for the model's internal thinking, which counts against the output budget.
      const res = await this.callResilient({ model, system, turns, jsonSchema, maxOutputTokens: (req.maxTokens ?? 2000) + 6000 }, req.tier);
      logger.debug({ task: req.toolName, model, ms: Date.now() - started, attempt, finish: res.finishReason }, "llm call");

      const raw = (res.text ?? "").trim();
      let problem: string;
      try {
        const parsed = req.schema.safeParse(JSON.parse(stripFences(raw)));
        if (parsed.success) return parsed.data;
        problem = parsed.error.message;
      } catch {
        problem = res.finishReason === "MAX_TOKENS" ? "the JSON was cut off (too long) — be more concise" : "the response was not valid JSON";
      }

      // Repair attempt: show the model exactly what was wrong.
      turns.push({ role: "model", text: raw || "(empty)" });
      turns.push({ role: "user", text: `Invalid output: ${problem}. Return the corrected JSON object only.` });
    }
    throw new Error(`${req.toolName}: output failed validation twice`);
  }
}

const DROP = new Set(["$schema", "minLength", "maxLength", "pattern", "exclusiveMaximum", "default", "const"]);
const HUGE = 1e15;

/**
 * Converts a Zod-generated JSON Schema to the subset Gemini's structured output documents
 * (type, properties, required, items, enum, min/max, min/maxItems, …). String length and
 * pattern limits are dropped here but are still enforced by Zod on every response, and
 * "X or null" (anyOf) becomes a type list such as ["integer", "null"].
 */
export function toGeminiSchema(node: unknown): Record<string, unknown> {
  return convert(node) as Record<string, unknown>;
}

function convert(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(convert);
  if (!node || typeof node !== "object") return node;
  const src = node as Record<string, unknown>;

  if (Array.isArray(src.anyOf)) {
    const branches = src.anyOf as Record<string, unknown>[];
    const nonNull = branches.filter((b) => b.type !== "null");
    if (nonNull.length === 1 && branches.length === 2) {
      const inner = convert(nonNull[0]) as Record<string, unknown>;
      const t = inner.type;
      const rest = Object.fromEntries(Object.entries(src).filter(([k]) => k !== "anyOf"));
      return { ...(convert(rest) as object), ...inner, type: [...(Array.isArray(t) ? t : [t]), "null"] };
    }
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) {
    if (DROP.has(k)) continue;
    if (k === "exclusiveMinimum" && typeof v === "number") {
      out.minimum = src.type === "integer" ? Math.floor(v) + 1 : v;
      continue;
    }
    if ((k === "maximum" || k === "minimum") && typeof v === "number" && Math.abs(v) > HUGE) continue;
    if (k === "properties" && v && typeof v === "object") {
      out.properties = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, convert(pv)]));
      continue;
    }
    out[k] = k === "enum" || k === "required" ? v : convert(v);
  }
  return out;
}

/** Defensive: strip ```json fences if a model adds them despite JSON mode. */
function stripFences(s: string): string {
  const m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return m ? m[1]! : s;
}
