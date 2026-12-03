import pino from "pino";

/**
 * Structured JSON logs. Email bodies, tokens and file contents are redacted
 * so they never land in log storage.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: process.env.INBOXLY_SERVICE ?? "inboxly" },
  redact: {
    paths: [
      "*.accessToken",
      "*.refreshToken",
      "*.access_token",
      "*.refresh_token",
      "*.body",
      "*.html",
      "*.text",
      "*.content",
      "authorization",
      "*.authorization",
    ],
    censor: "[redacted]",
  },
});

export type Logger = typeof logger;
