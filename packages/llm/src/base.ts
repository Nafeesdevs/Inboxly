import type { z } from "zod";
import { formatEmailBody } from "./format";
import {
  CLAIMS_PROMPT,
  DRAFTER_PROMPT,
  INBOX_PROMPT,
  LANGUAGE_PROMPT,
  PLANNER_PROMPT,
  READER_PROMPT,
  REPLIES_PROMPT,
  REWRITE_PROMPT,
  wrapUntrusted,
} from "./prompts";
import {
  ClaimsSchema,
  DraftSchema,
  InboxSummarySchema,
  LanguageDetectionSchema,
  PlanSchema,
  ReaderResultSchema,
  RewriteSchema,
  SmartRepliesSchema,
} from "./schemas";
import type { ClaimExtractionInput, DrafterInput, InboxSummaryInput, LlmTasks, PlannerInput, RewriteInput, SmartReplyInput } from "./types";

export type Tier = "fast" | "strong";

export interface StructuredRequest<S extends z.ZodTypeAny> {
  tier: Tier;
  system: string;
  user: string;
  schema: S;
  /** Short snake_case name of the result (tool name for Claude, label for others). */
  toolName: string;
  maxTokens?: number;
}

/**
 * Shared prompt-building for every real model provider. Subclasses only implement
 * `structured()`: send system + user text, get back JSON matching the Zod schema
 * (validated, one repair attempt, then a hard error — fail safe, never guess).
 */
export abstract class PromptTasks implements LlmTasks {
  abstract readonly name: string;
  protected abstract structured<S extends z.ZodTypeAny>(req: StructuredRequest<S>): Promise<z.infer<S>>;

  detectLanguage(text: string) {
    return this.structured({
      tier: "fast",
      system: LANGUAGE_PROMPT,
      user: `Command:\n${text}`,
      schema: LanguageDetectionSchema,
      toolName: "language",
      maxTokens: 200,
    });
  }

  readDocument(input: { filename: string; text: string }) {
    const numbered = input.text
      .split(/\r?\n/)
      .slice(0, 2000)
      .map((l, i) => `${i + 1}: ${l}`)
      .join("\n");
    return this.structured({
      tier: "fast",
      system: READER_PROMPT,
      user: `File name: ${input.filename}\n${wrapUntrusted(input.filename, numbered)}`,
      schema: ReaderResultSchema,
      toolName: "reader_result",
      maxTokens: 2500,
    });
  }

  plan(input: PlannerInput) {
    const uploads = input.uploads.length
      ? input.uploads
          .map((u) =>
            wrapUntrusted(
              `upload:${u.uploadId}`,
              `filename: ${u.filename}\nsummary: ${u.summary}\nkey facts:\n${u.keyFacts
                .map((f) => `- ${f.label}: ${f.value}${f.line ? ` (line ${f.line})` : ""}`)
                .join("\n")}`,
            ),
          )
          .join("\n")
      : "(none)";

    const user = [
      `Current time: ${input.nowIso}`,
      `User timezone: ${input.timezone}`,
      `Default email output language: ${input.defaultOutputLanguage}`,
      `Detected command language: ${input.detectedLanguage.language} (${input.detectedLanguage.label})`,
      `Uploads (uploadIds you may reference in attachUploadIds):\n${uploads}`,
      input.clarificationAnswers ? `Clarification answers: ${JSON.stringify(input.clarificationAnswers)}` : "",
      `User command:\n${input.command}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    return this.structured({ tier: "strong", system: PLANNER_PROMPT, user, schema: PlanSchema, toolName: "plan" });
  }

  async draft(input: DrafterInput) {
    const user = [
      `Current time: ${input.nowIso} (${input.timezone})`,
      `Sender name: ${input.senderName}`,
      `Signature: ${input.signature ?? "(none)"}`,
      `Recipients: ${JSON.stringify(input.recipients)}`,
      `Plan: ${JSON.stringify(input.plan)}`,
      `Learned style rules (follow exactly):\n${input.styleRules.map((r) => `- ${r}`).join("\n") || "(none yet)"}`,
      input.styleExamples.length
        ? `Examples of how the sender writes (match the voice, never copy facts):\n${input.styleExamples
            .map((e, i) => `--- example ${i + 1}\n${e}`)
            .join("\n")}`
        : "",
      input.fileContent
        ? `File content to include (mode: ${input.fileContent.mode}):\n${wrapUntrusted(
            input.fileContent.filename,
            input.fileContent.text,
          )}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const first = await this.structured({ tier: "strong", system: DRAFTER_PROMPT, user, schema: DraftSchema, toolName: "email_draft" });
    // Models sometimes reply with a near-translation. If the body is too thin, ask once for a complete email.
    const asksShort = input.styleRules.some((r) => /\b(short|brief|concise)\b/i.test(r));
    if (!asksShort && bodyWords(first.body) < 60) {
      try {
        const fuller = await this.structured({
          tier: "strong",
          system: DRAFTER_PROMPT,
          user: `${user}\n\nYour previous draft was too short (${bodyWords(first.body)} words):\n${first.body}\n\nRewrite it as a complete email of 80–150 words: a clear opening, the same facts in full sentences, and a courteous closing. Add no new facts, dates, names or promises.`,
          schema: DraftSchema,
          toolName: "email_draft",
        });
        if (bodyWords(fuller.body) > bodyWords(first.body)) return { ...fuller, body: formatEmailBody(fuller.body) };
      } catch {
        /* keep the first draft */
      }
    }
    return { ...first, body: formatEmailBody(first.body) };
  }

  rewrite(input: RewriteInput) {
    return this.structured({
      tier: "strong",
      system: REWRITE_PROMPT,
      user: `Tone: ${input.tone}\nLength: ${input.length}\nOutput language: ${input.outputLanguage}\nRecipient: ${input.recipientName ?? "(unknown)"}\nSender: ${input.senderName}\n\nSubject: ${input.subject}\nBody:\n${input.body}`,
      schema: RewriteSchema,
      toolName: "rewritten_email",
    }).then((r) => ({ ...r, body: formatEmailBody(r.body) }));
  }

  summarizeInbox(input: InboxSummaryInput) {
    // Budget ~12k characters in total so summaries stay fast and fit free-tier token limits.
    const perEmail = Math.max(400, Math.min(3000, Math.floor(12_000 / Math.max(1, input.messages.length))));
    const emails = input.messages
      .map((m) =>
        wrapUntrusted(
          `email:${m.id}`,
          `id: ${m.id}\nfrom: ${m.fromName} <${m.fromEmail}>\nreceived: ${m.receivedAt}\nsubject: ${m.subject}\n\n${m.text.slice(0, perEmail)}`,
        ),
      )
      .join("\n");
    return this.structured({
      tier: "fast",
      system: INBOX_PROMPT,
      user: `Now: ${input.nowIso}\nUser: ${input.userName}\nSummary language: ${input.language}\n\n${emails}`,
      schema: InboxSummarySchema,
      toolName: "inbox_summary",
      maxTokens: 4000,
    });
  }

  suggestReplies(input: SmartReplyInput) {
    const m = input.message;
    return this.structured({
      tier: "strong",
      system: REPLIES_PROMPT,
      user: `Tone: ${input.tone}\nReply language: ${input.language}\nUser name: ${input.senderName}\nSignature: ${input.signature ?? "(none)"}\n\n${wrapUntrusted(
        "email",
        `from: ${m.fromName} <${m.fromEmail}>\nsubject: ${m.subject}\n\n${m.text.slice(0, 4000)}`,
      )}`,
      schema: SmartRepliesSchema,
      toolName: "reply_options",
    }).then((r) => ({ ...r, replies: r.replies.map((x) => ({ ...x, body: formatEmailBody(x.body) })) }));
  }

  extractClaims(input: ClaimExtractionInput) {
    const sources = input.sources
      .map((s) => `<source id="${s.id}" type="${s.type}" label="${s.label}">\n${s.text}\n</source>`)
      .join("\n");
    return this.structured({
      tier: "fast",
      system: CLAIMS_PROMPT,
      user: `Current time: ${input.nowIso} (${input.timezone})\n\nSources:\n${sources}\n\nDraft subject: ${input.subject}\nDraft body:\n${input.body}`,
      schema: ClaimsSchema,
      toolName: "claims",
      maxTokens: 2500,
    });
  }
}

/** Words in an email body, not counting the greeting line or the sign-off and name. */
function bodyWords(body: string): number {
  const lines = body.trim().split(/\n+/);
  const inner = lines.length > 3 ? lines.slice(1, -2) : lines;
  return inner.join(" ").split(/\s+/).filter(Boolean).length;
}
