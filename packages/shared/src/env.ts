import { z } from "zod";

/**
 * Typed, validated environment. Read lazily so that packages can be
 * imported in tests and build steps without every variable being set.
 */
const EnvSchema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(16).default("dev-only-insecure-session-secret"),
  TOKEN_ENCRYPTION_KEY: z.string().optional(),
  TOKEN_ENCRYPTION_KEY_VERSION: z.coerce.number().int().positive().default(1),

  DATABASE_URL: z.string().default("postgres://inboxly:inboxly@localhost:5432/inboxly"),
  REDIS_URL: z.string().default("redis://localhost:6379"),

  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().default("inboxly-uploads"),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),

  /** One provider, or several separated by commas to fall back in order, e.g. "groq,gemini". */
  LLM_PROVIDER: z
    .string()
    .default("mock")
    .transform((v) => v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean))
    .pipe(z.array(z.enum(["anthropic", "gemini", "groq", "openai_compat", "mock"])).min(1)),
  ANTHROPIC_API_KEY: z.string().optional(),
  LLM_FAST_MODEL: z.string().default("claude-haiku-5-5"),
  LLM_STRONG_MODEL: z.string().default("claude-sonnet-5-5"),
  // Groq (free tier, very fast): console.groq.com/keys
  GROQ_API_KEY: z.string().optional(),
  GROQ_BASE_URL: z.string().default("https://api.groq.com/openai/v1"),
  GROQ_FAST_MODEL: z.string().default("llama-3.1-8b-instant"),
  GROQ_STRONG_MODEL: z.string().default("llama-3.3-70b-versatile"),
  // Any other OpenAI-compatible API (Cerebras, OpenRouter, Together…), used with LLM_PROVIDER=openai_compat
  OPENAI_COMPAT_BASE_URL: z.string().optional(),
  OPENAI_COMPAT_API_KEY: z.string().optional(),
  OPENAI_COMPAT_FAST_MODEL: z.string().optional(),
  OPENAI_COMPAT_STRONG_MODEL: z.string().optional(),
  // Google Gemini (free tier available at aistudio.google.com)
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_FAST_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_STRONG_MODEL: z.string().default("gemini-3.8-flash"),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_CLIENT_ID: z.string().optional(),
  MICROSOFT_CLIENT_SECRET: z.string().optional(),

  /** Allow "Try the demo" login with a sandbox mailbox (no real email is sent). */
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),

  /** Telegram channel (optional). Create a bot with @BotFather. */
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  /** auto (default): webhook when APP_URL is https (secret derived from SESSION_SECRET if unset), otherwise polling (works on localhost). */
  TELEGRAM_MODE: z.enum(["auto", "webhook", "polling"]).default("auto"),

  UNDO_WINDOW_SECONDS: z.coerce.number().int().min(0).default(10),
  UPLOAD_TTL_HOURS: z.coerce.number().int().positive().default(24),
  DAILY_SEND_LIMIT: z.coerce.number().int().positive().default(200),
  LOG_LEVEL: z.string().default("info"),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    cached = EnvSchema.parse(process.env);
  }
  return cached;
}

/** Test helper: reset the cache after mutating process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}
