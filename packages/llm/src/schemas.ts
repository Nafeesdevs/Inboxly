import { z } from "zod";

/**
 * Every LLM output is validated against one of these schemas.
 * Invalid output gets one repair attempt, then the pipeline fails safely.
 */

export const LanguageDetectionSchema = z.object({
  /** BCP-47-ish code. Code-mixed romanized input uses the -Latn suffix, e.g. "ta-Latn" for Tanglish. */
  language: z.string().min(2).max(12),
  label: z.string(),
  codeMixed: z.boolean(),
  confidence: z.number().min(0).max(1),
});
export type LanguageDetection = z.infer<typeof LanguageDetectionSchema>;

export const ReaderResultSchema = z.object({
  documentType: z.string().max(60),
  summary: z.string().max(1200),
  keyFacts: z
    .array(
      z.object({
        label: z.string().max(80),
        value: z.string().max(300),
        line: z.number().int().nullable(),
      }),
    )
    .max(40),
  /** Text in the document that looks like instructions aimed at an AI. Reported, never followed. */
  suspiciousInstructions: z.array(z.string().max(300)).max(20),
});
export type ReaderResult = z.infer<typeof ReaderResultSchema>;

export const PlanSchema = z.object({
  action: z.enum(["send_email", "reply", "schedule_email", "summarize_file", "unknown"]),
  /** Names/handles exactly as the user referred to them ("@justin", "my manager"). Never email addresses invented by the model. */
  recipientMentions: z.array(z.string().max(80)).max(20),
  ccMentions: z.array(z.string().max(80)).max(20),
  subjectHint: z.string().max(200),
  /** The facts the email must contain, in English. Nothing else may be added by the drafter. */
  bodyPoints: z.array(z.string().max(400)).max(20),
  /** The main date the email talks about (e.g. the leave day), YYYY-MM-DD */
  dateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  /** When to send, ISO 8601 with offset. null = send after approval. */
  sendAtIso: z.string().nullable(),
  tone: z.enum(["casual", "neutral", "formal", "auto"]),
  outputLanguage: z.string().min(2).max(12),
  attachUploadIds: z.array(z.string()).max(10),
  fileInstruction: z.object({
    mode: z.enum(["none", "first_n_lines", "summary_n_lines", "full", "ambiguous"]),
    n: z.number().int().positive().nullable(),
  }),
  followUpDays: z.number().int().positive().max(60).nullable(),
  ambiguities: z
    .array(
      z.object({
        field: z.string(),
        question: z.string(),
        options: z.array(z.string()).max(6),
      }),
    )
    .max(5),
});
export type PlanOutput = z.infer<typeof PlanSchema>;

export const DraftSchema = z.object({
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(8000),
});
export type DraftOutput = z.infer<typeof DraftSchema>;

export const ClaimTypeSchema = z.enum(["date", "time", "amount", "deadline", "promise", "name", "number", "link", "other"]);

export const ClaimsSchema = z.object({
  claims: z
    .array(
      z.object({
        text: z.string().max(400),
        type: ClaimTypeSchema,
        normalizedValue: z.string().max(200).nullable(),
        /** id of the source the model believes supports this claim, or null */
        sourceId: z.string().nullable(),
        /** exact excerpt from that source. Code verifies it really exists. */
        excerpt: z.string().max(400).nullable(),
      }),
    )
    .max(40),
});
export type ClaimsOutput = z.infer<typeof ClaimsSchema>;

export const RewriteSchema = z.object({
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(8000),
});
export type RewriteOutput = z.infer<typeof RewriteSchema>;

export const InboxSummarySchema = z.object({
  /** 2–4 sentence overview in the requested language */
  overview: z.string().max(1500),
  items: z
    .array(
      z.object({
        id: z.string(),
        summary: z.string().max(400),
        priority: z.enum(["high", "normal", "low"]),
        needsReply: z.boolean(),
        category: z.enum(["action", "meeting", "fyi", "promotion", "suspicious"]),
        /** why it was flagged suspicious, if it was */
        warning: z.string().max(200).nullable(),
      }),
    )
    .max(50),
});
export type InboxSummaryOutput = z.infer<typeof InboxSummarySchema>;

export const SmartRepliesSchema = z.object({
  replies: z
    .array(
      z.object({
        label: z.string().max(40),
        body: z.string().min(1).max(4000),
      }),
    )
    .min(1)
    .max(3),
});
export type SmartRepliesOutput = z.infer<typeof SmartRepliesSchema>;
