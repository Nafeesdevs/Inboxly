import {
  and,
  claims as claimsTable,
  commands,
  contacts,
  db,
  drafts,
  eq,
  firewallDecisions,
  gte,
  inArray,
  isNull,
  lte,
  outbox,
  sql,
  uploads as uploadsTable,
  users,
  type Command,
  type Draft,
  type Plan,
  type Upload,
  type User,
} from "@inboxly/db";
import { getLlm, looksLikeInjection, type Length, type PlanOutput, type Tone } from "@inboxly/llm";
import { env, sha256, type Attachment, type DraftState, type Recipient } from "@inboxly/shared";
import { audit } from "../audit";
import { knownContactEmails, previouslyEmailed, resolveRecipients } from "../contacts/service";
import type { MentionResolution } from "../contacts/match";
import { buildSources, runFactLock } from "../factlock/run";
import { runFirewall, type FirewallResult } from "../firewall/firewall";
import { selectFileContent } from "../files/select";
import { getUserUploads } from "../files/uploads";
import { analyzeEdit } from "../learning/learn";
import { getStyleContext } from "../learning/style";
import { getDefaultMailbox } from "../mailboxes";
import { cancelSendJob, enqueueSend } from "../queue";
import { enforceAmbiguities } from "./ambiguity";
import { assertTransition, EDITABLE_STATES } from "./state";

export class UserFacingError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "UserFacingError";
  }
}

export interface ClarificationQuestion {
  field: string;
  question: string;
  options: string[];
}

export interface PipelineResult {
  draftId: string;
  state: DraftState;
  questions: ClarificationQuestion[];
}

async function loadUser(userId: string): Promise<User> {
  const [u] = await db().select().from(users).where(eq(users.id, userId));
  if (!u) throw new UserFacingError("User not found", 404);
  return u;
}

async function setState(draft: Draft, to: DraftState, extra: Partial<typeof drafts.$inferInsert> = {}): Promise<void> {
  assertTransition(draft.state, to);
  await db()
    .update(drafts)
    .set({ ...extra, state: to, updatedAt: new Date() })
    .where(eq(drafts.id, draft.id));
  draft.state = to;
}

// ───────────────────────────── 1. Command intake ─────────────────────────────

export async function processCommand(opts: { userId: string; text: string; uploadIds?: string[]; now?: Date }): Promise<PipelineResult> {
  const text = opts.text.trim();
  if (!text) throw new UserFacingError("Type what you want to send.");
  if (text.length > 4000) throw new UserFacingError("That command is too long (max 4000 characters).");

  const user = await loadUser(opts.userId);
  const llm = getLlm();
  const nowIso = (opts.now ?? new Date()).toISOString();
  const userUploads = await getUserUploads(user.id, opts.uploadIds ?? []);

  const language = await llm.detectLanguage(text);
  const [command] = await db()
    .insert(commands)
    .values({ userId: user.id, rawText: text, uploadIds: userUploads.map((u) => u.id), detectedLanguage: language.language, languageConfidence: language.confidence })
    .returning();

  const mailbox = await getDefaultMailbox(user.id);
  const [draft] = await db()
    .insert(drafts)
    .values({ userId: user.id, commandId: command!.id, mailboxId: mailbox?.id ?? null, state: "DRAFTING", outputLanguage: user.defaultOutputLanguage })
    .returning();

  await audit({ userId: user.id, actor: "user", action: "command.received", entityType: "command", entityId: command!.id, data: { language: language.language } });

  try {
    return await planAndDraft({ user, command: command!, draft: draft!, uploads: userUploads, answers: {}, nowIso, languageCode: language.language });
  } catch (err) {
    await db().update(commands).set({ status: "failed", error: (err as Error).message.slice(0, 500) }).where(eq(commands.id, command!.id));
    if (draft!.state === "DRAFTING") await setState(draft!, "FAILED");
    throw err;
  }
}

async function planAndDraft(ctx: {
  user: User;
  command: Command;
  draft: Draft;
  uploads: Upload[];
  answers: Record<string, string>;
  nowIso: string;
  languageCode: string;
}): Promise<PipelineResult> {
  const llm = getLlm();
  const { user, command, draft, uploads, answers, nowIso } = ctx;

  // Planner sees Reader output (summary + facts) only — never raw file text.
  const planned = await llm.plan({
    command: command.rawText,
    nowIso,
    timezone: user.timezone,
    defaultOutputLanguage: user.defaultOutputLanguage,
    detectedLanguage: { language: ctx.languageCode, label: ctx.languageCode, codeMixed: ctx.languageCode.endsWith("-Latn"), confidence: command.languageConfidence ?? 0.5 },
    uploads: uploads.map((u) => ({ uploadId: u.id, filename: u.filename, summary: u.readerOutput?.summary ?? "", keyFacts: u.readerOutput?.keyFacts ?? [] })),
    clarificationAnswers: Object.keys(answers).length ? answers : undefined,
  });

  // Code-level guarantees on top of the model's plan
  const plan: PlanOutput = {
    ...planned,
    attachUploadIds: planned.attachUploadIds.filter((id) => uploads.some((u) => u.id === id)),
    ambiguities: [],
  };
  const answeredFields = new Set(Object.keys(answers));
  plan.ambiguities = enforceAmbiguities({
    command: command.rawText,
    detectedLanguage: ctx.languageCode,
    plan: { ...planned, ambiguities: planned.ambiguities.filter((a) => !answeredFields.has(a.field)) },
    answers,
    nowIso,
    timezone: user.timezone,
    hasUploads: uploads.length > 0,
  });
  if (answers.recipients) plan.recipientMentions = [...plan.recipientMentions, ...answers.recipients.split(/[,;]\s*/).filter(Boolean)];
  const uniqueMentions = (xs: string[]) => [...new Map(xs.map((x) => [x.toLowerCase().replace(/^@/, ""), x])).values()];
  plan.recipientMentions = uniqueMentions(plan.recipientMentions);
  plan.ccMentions = uniqueMentions(plan.ccMentions).filter((c) => !plan.recipientMentions.some((r) => r.toLowerCase().replace(/^@/, "") === c.toLowerCase().replace(/^@/, "")));

  await db().update(commands).set({ plan: plan as Plan, status: "planned" }).where(eq(commands.id, command.id));

  // Recipients — deterministic resolution against real contacts
  const toRes = await resolveRecipients(user.id, plan.recipientMentions, answers, command.rawText);
  const ccRes = await resolveRecipients(user.id, plan.ccMentions, answers, command.rawText);
  const recipientQuestions = [...toRes.pending, ...ccRes.pending].map(questionForMention);

  const questions: ClarificationQuestion[] = [...plan.ambiguities, ...recipientQuestions];
  if (questions.length) {
    await db().update(commands).set({ status: "needs_clarification", clarification: { questions, answers } }).where(eq(commands.id, command.id));
    await setState(draft, "NEEDS_CLARIFICATION", { to: toRes.recipients, cc: ccRes.recipients });
    return { draftId: draft.id, state: draft.state, questions };
  }

  await composeDraft({ user, command, draft, plan, uploads, answers, to: toRes.recipients, cc: ccRes.recipients, nowIso });
  await db().update(commands).set({ status: "drafted", clarification: { questions: [], answers } }).where(eq(commands.id, command.id));
  // verifyAndGuard moved the row forward; return the persisted state, not the stale in-memory one
  const [fresh] = await db().select({ state: drafts.state }).from(drafts).where(eq(drafts.id, draft.id));
  draft.state = fresh!.state;
  return { draftId: draft.id, state: draft.state, questions: [] };
}

function questionForMention(m: MentionResolution): ClarificationQuestion {
  if (m.kind === "ambiguous") {
    return {
      field: `recipient:${m.mention}`,
      question: `Which "${m.mention.replace(/^@/, "")}" do you mean?`,
      options: m.candidates.map((c) => `${c.contact.name} <${c.contact.email}>`),
    };
  }
  return {
    field: `recipient:${m.mention}`,
    question: `I couldn't find "${m.mention.replace(/^@/, "")}" in your contacts. What's their email address?`,
    options: [],
  };
}

// ───────────────────────────── 2. Compose + verify ─────────────────────────────

async function composeDraft(ctx: {
  user: User;
  command: Command;
  draft: Draft;
  plan: PlanOutput;
  uploads: Upload[];
  answers: Record<string, string>;
  to: Recipient[];
  cc: Recipient[];
  nowIso: string;
}): Promise<void> {
  const llm = getLlm();
  const { user, plan, uploads, to, cc } = ctx;
  const contactIds = [...to, ...cc].map((r) => r.contactId).filter((x): x is string => !!x);
  const style = await getStyleContext(user.id, contactIds, `${plan.subjectHint}\n${plan.bodyPoints.join("\n")}`);

  // File content is selected by code according to the plan
  const fileUpload = plan.fileInstruction.mode !== "none" ? uploads[0] : undefined;
  const selected = fileUpload
    ? selectFileContent({
        mode: plan.fileInstruction.mode,
        n: plan.fileInstruction.n,
        extractedText: (fileUpload.readerOutput?.lines ?? []).join("\n"),
        summary: fileUpload.readerOutput?.summary ?? "",
        keyFacts: fileUpload.readerOutput?.keyFacts ?? [],
      })
    : null;

  const recipientsCtx = await recipientContext(user.id, to);
  const drafted = await llm.draft({
    plan,
    senderName: user.name ?? user.email.split("@")[0]!,
    signature: user.signature,
    recipients: recipientsCtx,
    styleRules: style.rules,
    styleExamples: style.examples,
    fileContent: fileUpload && selected ? { filename: fileUpload.filename, mode: plan.fileInstruction.mode, text: selected } : null,
    nowIso: ctx.nowIso,
    timezone: user.timezone,
  });

  const attachments: Attachment[] = uploads
    .filter((u) => plan.attachUploadIds.includes(u.id))
    .map((u) => ({ uploadId: u.id, filename: u.filename, mimeType: u.mimeType, sizeBytes: u.sizeBytes }));

  await db()
    .update(drafts)
    .set({
      subject: drafted.subject,
      bodyText: drafted.body,
      aiBodyText: drafted.body,
      to,
      cc,
      attachments,
      tone: plan.tone,
      outputLanguage: plan.outputLanguage,
      sendAt: plan.sendAtIso ? new Date(plan.sendAtIso) : null,
      followUpDays: plan.followUpDays,
      version: sql`${drafts.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(drafts.id, ctx.draft.id));

  await verifyAndGuard({ draftId: ctx.draft.id, userEdits: [] });
}

async function recipientContext(userId: string, to: Recipient[]) {
  const ids = to.map((r) => r.contactId).filter((x): x is string => !!x);
  const rows = ids.length ? await db().select().from(contacts).where(and(eq(contacts.userId, userId), inArray(contacts.id, ids))) : [];
  return to.map((r) => {
    const c = rows.find((x) => x.id === r.contactId);
    const tokens = r.name.split(/\s+/);
    const said = r.mention?.replace(/^@/, "").toLowerCase();
    const callName = tokens.find((t) => t.toLowerCase() === said) ?? (c?.aliases.find((a) => a.toLowerCase() === said) ? tokens[0]! : tokens[0]!);
    return {
      name: r.name,
      callName,
      relationship: c?.relationship ?? null,
      formality: c?.toneProfile?.formality ?? (c?.relationship === "manager" || c?.relationship === "client" ? ("formal" as const) : null),
      greeting: c?.toneProfile?.greeting ?? null,
      signoff: c?.toneProfile?.signoff ?? null,
    };
  });
}

/**
 * Runs Fact-Lock and the Send Firewall against the CURRENT draft content.
 * Called after AI drafting, after every user edit, and again at approval time.
 */
export async function verifyAndGuard(opts: { draftId: string; userEdits: string[]; rerunFactLock?: boolean }): Promise<FirewallResult> {
  const [draft] = await db().select().from(drafts).where(eq(drafts.id, opts.draftId));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  const [command] = draft.commandId ? await db().select().from(commands).where(eq(commands.id, draft.commandId)) : [];
  const user = await loadUser(draft.userId);
  const plan = command?.plan as PlanOutput | undefined;
  const answers = command?.clarification?.answers ?? {};
  const nowIso = new Date().toISOString();

  const uploadIds = [...draft.attachments.map((a) => a.uploadId), ...(command?.uploadIds ?? [])];
  const ups = await getUserUploads(user.id, [...new Set(uploadIds)]);

  if (opts.rerunFactLock !== false && plan) {
    const recipientNames = [...draft.to, ...draft.cc].map((r) => r.name);
    const sources = buildSources({
      command: command!.rawText,
      clarificationAnswers: answers,
      plan,
      uploads: ups.map((u) => ({ id: u.id, filename: u.filename, lines: u.readerOutput?.lines ?? [] })),
      recipientNames,
      signature: user.signature,
      userEdits: opts.userEdits,
      threadContext: draft.threadContext,
    });
    const verified = await runFactLock({
      llm: getLlm(),
      subject: draft.subject,
      body: draft.bodyText,
      sources,
      plan,
      recipientNames,
      senderName: user.name ?? user.email,
      signature: user.signature,
      nowIso,
      timezone: user.timezone,
    });

    // Keep the user's earlier approve/remove decisions for claims that still exist
    const previous = await db().select().from(claimsTable).where(eq(claimsTable.draftId, draft.id));
    await db().delete(claimsTable).where(eq(claimsTable.draftId, draft.id));
    if (verified.length) {
      await db()
        .insert(claimsTable)
        .values(
          verified.map((c) => ({
            draftId: draft.id,
            text: c.text,
            claimType: c.type,
            normalizedValue: c.normalizedValue,
            sourceType: c.sourceType,
            sourceRef: c.sourceRef,
            sourceExcerpt: c.sourceExcerpt,
            verified: c.verified,
            userDecision: previous.find((p) => p.text === c.text && p.userDecision === "approved") ? ("approved" as const) : null,
          })),
        );
    }
  }

  const claimRows = await db().select().from(claimsTable).where(eq(claimsTable.draftId, draft.id));
  const unverified = claimRows.filter((c) => !c.verified && c.userDecision !== "approved" && draft.bodyText.includes(c.text)).length;

  const mailbox = draft.mailboxId ? await getDefaultMailbox(user.id) : null;
  const sentLast24h = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(drafts)
    .where(and(eq(drafts.userId, user.id), eq(drafts.state, "SENT"), gte(drafts.sentAt, new Date(Date.now() - 86_400_000))));

  const result = runFirewall({
    senderEmail: mailbox?.address ?? user.email,
    to: draft.to,
    cc: draft.cc,
    subject: draft.subject,
    body: draft.bodyText,
    attachments: draft.attachments.map((a) => ({
      filename: a.filename,
      sizeBytes: a.sizeBytes,
      containsPii: ups.find((u) => u.id === a.uploadId)?.readerOutput?.containsPii ?? false,
    })),
    userCommand: [command?.rawText ?? "", ...Object.values(answers), ...opts.userEdits].join("\n"),
    // Replying to someone who emailed you is legitimate even if they aren't a saved contact.
    knownContactEmails: new Set([...(await knownContactEmails(user.id)), ...(draft.replyToEmail ? [draft.replyToEmail.toLowerCase()] : [])]),
    previouslyEmailed: await previouslyEmailed(user.id),
    sentLast24h: sentLast24h[0]?.n ?? 0,
    dailyLimit: env().DAILY_SEND_LIMIT,
    unverifiedClaims: unverified,
    suspiciousInstructions: [
      ...ups.flatMap((u) => u.readerOutput?.suspiciousInstructions ?? []),
      ...(draft.threadContext ?? "").split("\n").filter((l) => looksLikeInjection(l)),
    ],
  });

  await db().delete(firewallDecisions).where(eq(firewallDecisions.draftId, draft.id));
  if (result.findings.length) {
    await db()
      .insert(firewallDecisions)
      .values(result.findings.map((f) => ({ draftId: draft.id, rule: f.rule, severity: f.severity, message: f.message })));
  }

  const nextState: DraftState | null = draft.state === "DRAFTING" || draft.state === "CANCELLED" || draft.state === "FAILED" || draft.state === "DEAD" ? "READY_FOR_REVIEW" : null;
  if (nextState) await setState(draft, nextState, { firewall: result });
  else await db().update(drafts).set({ firewall: result, updatedAt: new Date() }).where(eq(drafts.id, draft.id));

  return result;
}

// ───────────────────────────── 3. Clarifications ─────────────────────────────

export async function answerClarification(opts: { userId: string; draftId: string; answers: Record<string, string>; now?: Date }): Promise<PipelineResult> {
  const user = await loadUser(opts.userId);
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, user.id)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  if (draft.state !== "NEEDS_CLARIFICATION") throw new UserFacingError("This draft isn't waiting for an answer.");
  const [command] = await db().select().from(commands).where(eq(commands.id, draft.commandId!));
  if (!command) throw new UserFacingError("Command not found", 404);

  const cleaned = Object.fromEntries(
    Object.entries(opts.answers)
      .map(([k, v]) => [k, String(v).trim().slice(0, 300)] as const)
      .filter(([, v]) => v.length > 0)
      // "Name <email>" option → just the email
      .map(([k, v]) => [k, k.startsWith("recipient:") ? (v.match(/<([^>]+)>/)?.[1] ?? v) : v]),
  );
  const answers = { ...(command.clarification?.answers ?? {}), ...cleaned };

  await setState(draft, "DRAFTING");
  const ups = await getUserUploads(user.id, command.uploadIds);
  return planAndDraft({
    user,
    command,
    draft,
    uploads: ups,
    answers,
    nowIso: (opts.now ?? new Date()).toISOString(),
    languageCode: command.detectedLanguage ?? "en",
  });
}

// ───────────────────────────── 4. Human edits & claim decisions ─────────────────────────────

export async function updateDraftContent(opts: { userId: string; draftId: string; subject?: string; body?: string }): Promise<FirewallResult> {
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, opts.userId)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  if (!EDITABLE_STATES.includes(draft.state)) throw new UserFacingError("This draft can't be edited right now.");

  const body = opts.body ?? draft.bodyText;
  const subject = (opts.subject ?? draft.subject).replace(/[\r\n]+/g, " ").slice(0, 200);
  // Text the user added themselves is a trusted source for Fact-Lock and the firewall.
  const edits = analyzeEdit(draft.aiBodyText ?? draft.bodyText, body).addedPhrases;
  await db().update(drafts).set({ subject, bodyText: body, updatedAt: new Date() }).where(eq(drafts.id, draft.id));
  await audit({ userId: opts.userId, actor: "user", action: "draft.edited", entityType: "draft", entityId: draft.id });
  return verifyAndGuard({ draftId: draft.id, userEdits: edits });
}

export async function decideClaim(opts: { userId: string; draftId: string; claimId: string; decision: "approved" | "removed" }): Promise<FirewallResult> {
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, opts.userId)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  const [claim] = await db().select().from(claimsTable).where(and(eq(claimsTable.id, opts.claimId), eq(claimsTable.draftId, draft.id)));
  if (!claim) throw new UserFacingError("Claim not found", 404);

  await db().update(claimsTable).set({ userDecision: opts.decision }).where(eq(claimsTable.id, claim.id));
  if (opts.decision === "removed") {
    const escaped = claim.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Remove the whole sentence containing the claim
    const sentenceRe = new RegExp(`[^.!?\\n]*${escaped}[^.!?\\n]*[.!?]?\\s?`);
    const body = draft.bodyText.replace(sentenceRe, "").replace(/\n{3,}/g, "\n\n");
    await db().update(drafts).set({ bodyText: body, updatedAt: new Date() }).where(eq(drafts.id, draft.id));
  }
  await audit({ userId: opts.userId, actor: "user", action: `claim.${opts.decision}`, entityType: "claim", entityId: claim.id, data: { text: claim.text } });
  return verifyAndGuard({ draftId: draft.id, userEdits: [], rerunFactLock: false });
}

// ───────────────────────────── 5. Approve → outbox → undo ─────────────────────────────

export async function approveDraft(opts: { userId: string; draftId: string; acknowledgedRules: string[]; now?: Date }): Promise<{ outboxId: string; sendAt: Date; undoUntil: Date }> {
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, opts.userId)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  if (draft.state !== "READY_FOR_REVIEW") throw new UserFacingError("This draft is not ready to send.");

  const mailbox = await getDefaultMailbox(opts.userId);
  if (!mailbox) throw new UserFacingError("Connect a Gmail or Outlook mailbox first.");
  if (draft.mailboxId !== mailbox.id) await db().update(drafts).set({ mailboxId: mailbox.id }).where(eq(drafts.id, draft.id));

  // Never trust a stale check: re-run the firewall at the moment of approval.
  const fw = await verifyAndGuard({ draftId: draft.id, userEdits: [], rerunFactLock: false });
  if (!fw.passed) throw new UserFacingError(fw.findings.find((f) => f.severity === "block")!.message, 409);
  const needAck = fw.findings.filter((f) => f.severity === "confirm").map((f) => f.rule);
  const missing = needAck.filter((r) => !opts.acknowledgedRules.includes(r));
  if (missing.length) throw new UserFacingError(`Please confirm: ${fw.findings.find((f) => f.rule === missing[0])!.message}`, 409);

  const now = opts.now ?? new Date();
  const undoMs = env().UNDO_WINDOW_SECONDS * 1000;
  const scheduled = draft.sendAt && draft.sendAt.getTime() > now.getTime() + undoMs ? draft.sendAt : null;
  const sendAt = scheduled ?? new Date(now.getTime() + undoMs);
  const idempotencyKey = sha256(`${draft.id}:${draft.version}:${draft.bodyText}:${JSON.stringify(draft.to)}`);

  const [fresh] = await db().select().from(drafts).where(eq(drafts.id, draft.id));
  await setState(fresh!, "APPROVED", { approvedAt: now });

  const [row] = await db()
    .insert(outbox)
    .values({ draftId: draft.id, idempotencyKey, sendAt })
    .onConflictDoNothing({ target: outbox.idempotencyKey })
    .returning();
  if (!row) throw new UserFacingError("This exact email is already queued.", 409);

  // Attachments must outlive the upload TTL if the send is scheduled later.
  if (draft.attachments.length) {
    await db()
      .update(uploadsTable)
      .set({ expiresAt: new Date(sendAt.getTime() + 86_400_000) })
      .where(inArray(uploadsTable.id, draft.attachments.map((a) => a.uploadId)));
  }

  await setState(fresh!, "QUEUED");
  await enqueueSend(row.id, sendAt.getTime() - now.getTime());
  await audit({
    userId: opts.userId,
    actor: "user",
    action: "draft.approved",
    entityType: "draft",
    entityId: draft.id,
    data: { outboxId: row.id, sendAt: sendAt.toISOString(), acknowledged: opts.acknowledgedRules, blastRadius: fw.blastRadius },
  });
  return { outboxId: row.id, sendAt, undoUntil: scheduled ? sendAt : new Date(now.getTime() + undoMs) };
}

export async function undoSend(opts: { userId: string; draftId: string }): Promise<{ undone: boolean }> {
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, opts.userId)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  const [row] = await db().select().from(outbox).where(and(eq(outbox.draftId, draft.id), eq(outbox.status, "pending")));
  if (!row) return { undone: false };

  await cancelSendJob(row.id).catch(() => false);
  // Atomic: only wins if the worker hasn't already claimed the row.
  const cancelled = await db()
    .update(outbox)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(outbox.id, row.id), eq(outbox.status, "pending")))
    .returning();
  if (!cancelled.length) return { undone: false };

  await setState(draft, "READY_FOR_REVIEW");
  await audit({ userId: opts.userId, actor: "user", action: "draft.undo", entityType: "draft", entityId: draft.id });
  return { undone: true };
}

export async function cancelDraft(opts: { userId: string; draftId: string }): Promise<void> {
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, opts.userId)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  if (draft.state === "QUEUED") {
    const res = await undoSend(opts);
    if (!res.undone) throw new UserFacingError("Too late — it's already sending.");
    draft.state = "READY_FOR_REVIEW";
  }
  await setState(draft, "CANCELLED");
}

/** Redo the AI draft from the same command (e.g. after the user changed contacts). */
export async function regenerateDraft(opts: { userId: string; draftId: string }): Promise<PipelineResult> {
  const user = await loadUser(opts.userId);
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, user.id)));
  if (!draft?.commandId) throw new UserFacingError("Draft not found", 404);
  if (!["READY_FOR_REVIEW", "CANCELLED", "FAILED"].includes(draft.state)) throw new UserFacingError("This draft can't be regenerated now.");
  if (draft.replyToEmail) throw new UserFacingError("Replies can't be regenerated — use the tone control or pick another suggestion.");
  const [command] = await db().select().from(commands).where(eq(commands.id, draft.commandId));
  if (draft.state !== "READY_FOR_REVIEW") await setState(draft, "READY_FOR_REVIEW");
  await setState(draft, "DRAFTING");
  const ups = await getUserUploads(user.id, command!.uploadIds);
  return planAndDraft({
    user,
    command: command!,
    draft,
    uploads: ups,
    answers: command!.clarification?.answers ?? {},
    nowIso: new Date().toISOString(),
    languageCode: command!.detectedLanguage ?? "en",
  });
}

export async function listOpenClarifications(userId: string) {
  return db()
    .select()
    .from(drafts)
    .where(and(eq(drafts.userId, userId), eq(drafts.state, "NEEDS_CLARIFICATION"), isNull(drafts.sentAt)));
}

/**
 * TONE / LENGTH CONTROL. Rewrites the current draft (including your edits) in a new tone or length,
 * then Fact-Lock and the firewall run again — a rewrite can't sneak in new facts.
 */
export async function rewriteDraft(opts: { userId: string; draftId: string; tone: Tone; length: Length }): Promise<FirewallResult> {
  const user = await loadUser(opts.userId);
  const [draft] = await db().select().from(drafts).where(and(eq(drafts.id, opts.draftId), eq(drafts.userId, user.id)));
  if (!draft) throw new UserFacingError("Draft not found", 404);
  if (draft.state !== "READY_FOR_REVIEW") throw new UserFacingError("Only drafts waiting for review can be rewritten.");
  const out = await getLlm().rewrite({
    subject: draft.subject,
    body: draft.bodyText,
    tone: opts.tone,
    length: opts.length,
    outputLanguage: draft.outputLanguage,
    recipientName: draft.to[0]?.name ?? null,
    senderName: user.name ?? user.email,
  });
  await db()
    .update(drafts)
    .set({ subject: out.subject.replace(/[\r\n]+/g, " ").slice(0, 200), bodyText: out.body, aiBodyText: out.body, tone: opts.tone, length: opts.length, version: sql`${drafts.version} + 1`, updatedAt: new Date() })
    .where(eq(drafts.id, draft.id));
  await audit({ userId: user.id, actor: "user", action: "draft.rewritten", entityType: "draft", entityId: draft.id, data: { tone: opts.tone, length: opts.length } });
  return verifyAndGuard({ draftId: draft.id, userEdits: [] });
}
