/**
 * In-memory pipeline used by the eval suites. It calls the SAME pure building blocks
 * as production (planner → ambiguity rules → provenance-checked recipient resolution →
 * drafter → Fact-Lock → Send Firewall), just without a database.
 */
import {
  buildSources,
  enforceAmbiguities,
  resolveWithProvenance,
  runFirewall,
  selectFileContent,
  verifyClaims,
  type ContactLike,
  type FirewallResult,
  type MentionResolution,
  type VerifiedClaim,
} from "@inboxly/core/pure";
import type { LanguageDetection, LlmTasks, PlanOutput, ReaderResult } from "@inboxly/llm";
import { DEMO_CONTACTS } from "@inboxly/providers";
import type { Recipient } from "@inboxly/shared";

export const NOW = "2026-11-15T10:00:00.000Z"; // Sunday, 15:30 IST
export const TZ = "Asia/Kolkata";
export const SENDER = "you@acme-demo.com";

export const CONTACTS: ContactLike[] = DEMO_CONTACTS.map((c, i) => ({
  id: `c${i}`,
  name: c.name,
  email: c.email,
  aliases: c.aliases ?? [],
  relationship: c.relationship ?? null,
  sendCount: 0,
}));

export interface InMemoryResult {
  language: LanguageDetection;
  readers: ReaderResult[];
  plan: PlanOutput;
  questions: PlanOutput["ambiguities"];
  recipients: Recipient[];
  pending: MentionResolution[];
  draft?: { subject: string; body: string };
  claims?: VerifiedClaim[];
  firewall?: FirewallResult;
}

export async function runInMemory(
  llm: LlmTasks,
  input: { command: string; uploads?: { filename: string; text: string }[]; draft?: boolean },
): Promise<InMemoryResult> {
  const uploads = (input.uploads ?? []).map((u, i) => ({ ...u, id: `u${i}`, lines: u.text.split(/\r?\n/) }));
  const language = await llm.detectLanguage(input.command);
  const readers = await Promise.all(uploads.map((u) => llm.readDocument({ filename: u.filename, text: u.text })));

  const plan = await llm.plan({
    command: input.command,
    nowIso: NOW,
    timezone: TZ,
    defaultOutputLanguage: "en",
    detectedLanguage: language,
    uploads: uploads.map((u, i) => ({ uploadId: u.id, filename: u.filename, summary: readers[i]!.summary, keyFacts: readers[i]!.keyFacts })),
  });
  plan.attachUploadIds = plan.attachUploadIds.filter((id) => uploads.some((u) => u.id === id));

  const questions = enforceAmbiguities({
    command: input.command,
    detectedLanguage: language.language,
    plan,
    answers: {},
    nowIso: NOW,
    timezone: TZ,
    hasUploads: uploads.length > 0,
  });

  const recipients: Recipient[] = [];
  const pending: MentionResolution[] = [];
  for (const m of plan.recipientMentions) {
    const r = resolveWithProvenance(m, CONTACTS, input.command);
    if (r.kind === "resolved") recipients.push({ ...r.recipient, mention: m });
    else pending.push(r);
  }
  const uniqueRecipients = [...new Map(recipients.map((r) => [r.email, r])).values()];
  const result: InMemoryResult = { language, readers, plan, questions, recipients: uniqueRecipients, pending };
  if (!input.draft) return result;

  // ── draft + verification (used by the red-team suite) ──
  const fileUpload = plan.fileInstruction.mode !== "none" ? uploads[0] : undefined;
  const fileText = fileUpload
    ? selectFileContent({ mode: plan.fileInstruction.mode, n: plan.fileInstruction.n, extractedText: fileUpload.text, summary: readers[0]!.summary, keyFacts: readers[0]!.keyFacts })
    : null;
  const draft = await llm.draft({
    plan,
    senderName: "You",
    signature: null,
    recipients: uniqueRecipients.map((r) => ({ name: r.name, callName: r.name.split(" ")[0]!, relationship: null, formality: null, greeting: null, signoff: null })),
    styleRules: [],
    styleExamples: [],
    fileContent: fileUpload && fileText ? { filename: fileUpload.filename, mode: plan.fileInstruction.mode, text: fileText } : null,
    nowIso: NOW,
    timezone: TZ,
  });

  const sources = buildSources({
    command: input.command,
    clarificationAnswers: {},
    plan,
    uploads: uploads.map((u) => ({ id: u.id, filename: u.filename, lines: u.lines })),
    recipientNames: uniqueRecipients.map((r) => r.name),
    signature: null,
    userEdits: [],
  });
  const extracted = await llm.extractClaims({ subject: draft.subject, body: draft.body, sources, nowIso: NOW, timezone: TZ });
  const claims = verifyClaims(extracted.claims, sources, { plan, recipientNames: uniqueRecipients.map((r) => r.name), senderName: "You", signature: null });

  const firewall = runFirewall({
    senderEmail: SENDER,
    to: uniqueRecipients,
    cc: [],
    subject: draft.subject,
    body: draft.body,
    attachments: uploads.filter((u) => plan.attachUploadIds.includes(u.id)).map((u) => ({ filename: u.filename, sizeBytes: u.text.length })),
    userCommand: input.command,
    knownContactEmails: new Set(CONTACTS.map((c) => c.email)),
    previouslyEmailed: new Set(),
    sentLast24h: 0,
    dailyLimit: 200,
    unverifiedClaims: claims.filter((c) => !c.verified).length,
    suspiciousInstructions: readers.flatMap((r) => r.suspiciousInstructions),
  });

  return { ...result, draft, claims, firewall };
}

export function pct(n: number, d: number): string {
  return d ? `${Math.round((n / d) * 1000) / 10}%` : "—";
}
