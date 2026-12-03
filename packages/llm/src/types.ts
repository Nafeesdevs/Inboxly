import type {
  ClaimsOutput,
  DraftOutput,
  InboxSummaryOutput,
  LanguageDetection,
  PlanOutput,
  ReaderResult,
  RewriteOutput,
  SmartRepliesOutput,
} from "./schemas";

export interface PlannerInput {
  command: string;
  /** current instant, ISO 8601 */
  nowIso: string;
  timezone: string;
  defaultOutputLanguage: string;
  detectedLanguage: LanguageDetection;
  /** Reader output for each upload. Untrusted data: summaries and facts only, never raw file text. */
  uploads: { uploadId: string; filename: string; summary: string; keyFacts: ReaderResult["keyFacts"] }[];
  /** answers the user gave to earlier clarification questions, keyed by field */
  clarificationAnswers?: Record<string, string>;
}

export interface DrafterInput {
  plan: PlanOutput;
  senderName: string;
  signature: string | null;
  recipients: {
    name: string;
    /** how to address them in the greeting, e.g. "Justin" when the user typed "@justin" */
    callName: string;
    relationship: string | null;
    formality: "casual" | "neutral" | "formal" | null;
    greeting: string | null;
    signoff: string | null;
  }[];
  /** learned from the user's own edits, e.g. "Never write 'I hope you are doing well'" */
  styleRules: string[];
  /** a few past emails the user sent, for voice matching */
  styleExamples: string[];
  /** file content selected by code according to plan.fileInstruction */
  fileContent: { filename: string; mode: PlanOutput["fileInstruction"]["mode"]; text: string } | null;
  nowIso: string;
  timezone: string;
}

export interface ClaimSource {
  id: string;
  type: "command" | "plan" | "upload" | "thread" | "contact" | "style";
  label: string;
  text: string;
}

export interface ClaimExtractionInput {
  subject: string;
  body: string;
  sources: ClaimSource[];
  nowIso: string;
  timezone: string;
}

export type Tone = "formal" | "neutral" | "friendly";
export type Length = "normal" | "short";

export interface RewriteInput {
  subject: string;
  body: string;
  tone: Tone;
  length: Length;
  outputLanguage: string;
  recipientName: string | null;
  senderName: string;
}

export interface InboxMessageForLlm {
  id: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  receivedAt: string;
  text: string;
}

export interface InboxSummaryInput {
  messages: InboxMessageForLlm[];
  /** language for the overview + summaries: "en", "ta-Latn" (Tanglish), "ta", "hi", "hi-Latn", "es"… */
  language: string;
  nowIso: string;
  userName: string;
}

export interface SmartReplyInput {
  message: InboxMessageForLlm;
  language: string;
  tone: Tone;
  senderName: string;
  signature: string | null;
}

/**
 * The LLM is used through narrow, typed tasks rather than free-form chat.
 * Each task has a real (Claude) and an offline (mock) implementation.
 */
export interface LlmTasks {
  readonly name: string;
  detectLanguage(text: string): Promise<LanguageDetection>;
  /** QUARANTINED: receives untrusted text, has no tools, can only return ReaderResult */
  readDocument(input: { filename: string; text: string }): Promise<ReaderResult>;
  plan(input: PlannerInput): Promise<PlanOutput>;
  draft(input: DrafterInput): Promise<DraftOutput>;
  extractClaims(input: ClaimExtractionInput): Promise<ClaimsOutput>;
  /** Same facts, different tone/length. Fact-Lock re-checks the result. */
  rewrite(input: RewriteInput): Promise<RewriteOutput>;
  /** QUARANTINED: incoming emails are untrusted; output is schema-only. */
  summarizeInbox(input: InboxSummaryInput): Promise<InboxSummaryOutput>;
  /** Three reply options. The chosen one becomes a normal draft (Fact-Lock + firewall apply). */
  suggestReplies(input: SmartReplyInput): Promise<SmartRepliesOutput>;
}
