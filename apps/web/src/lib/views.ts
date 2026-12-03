import "server-only";
import { and, claims, commands, db, desc, drafts, eq, inArray, mailboxAccounts, outbox } from "@inboxly/db";
import { UserFacingError, type ClarificationQuestion } from "@inboxly/core";
import type { Attachment, BlastRadius, DraftState, FirewallFinding, Recipient } from "@inboxly/shared";

export interface ClaimView {
  id: string;
  text: string;
  claimType: string;
  verified: boolean;
  userDecision: "approved" | "removed" | null;
  sourceType: string;
  sourceRef: string | null;
  sourceExcerpt: string | null;
}

export interface DraftView {
  id: string;
  state: DraftState;
  subject: string;
  bodyText: string;
  to: Recipient[];
  cc: Recipient[];
  attachments: Attachment[];
  outputLanguage: string;
  tone: string;
  length: string;
  isReply: boolean;
  threadContext: string | null;
  sendAt: string | null;
  sentAt: string | null;
  followUpDays: number | null;
  createdAt: string;
  mailbox: { address: string; provider: string } | null;
  command: { rawText: string; detectedLanguage: string | null } | null;
  questions: ClarificationQuestion[];
  claims: ClaimView[];
  firewall: { findings: FirewallFinding[]; blastRadius: BlastRadius; passed: boolean } | null;
  outbox: { status: string; sendAt: string; lastError: string | null } | null;
}

export async function getDraftView(userId: string, draftId: string): Promise<DraftView> {
  const [d] = await db().select().from(drafts).where(and(eq(drafts.id, draftId), eq(drafts.userId, userId)));
  if (!d) throw new UserFacingError("Draft not found", 404);
  const [cmd] = d.commandId ? await db().select().from(commands).where(eq(commands.id, d.commandId)) : [];
  const [mb] = d.mailboxId ? await db().select().from(mailboxAccounts).where(eq(mailboxAccounts.id, d.mailboxId)) : [];
  const claimRows = await db().select().from(claims).where(eq(claims.draftId, d.id));
  const [ob] = await db().select().from(outbox).where(eq(outbox.draftId, d.id)).orderBy(desc(outbox.createdAt)).limit(1);

  return {
    id: d.id,
    state: d.state,
    subject: d.subject,
    bodyText: d.bodyText,
    to: d.to,
    cc: d.cc,
    attachments: d.attachments,
    outputLanguage: d.outputLanguage,
    tone: d.tone,
    length: d.length,
    isReply: !!d.replyToEmail,
    threadContext: d.threadContext,
    sendAt: d.sendAt?.toISOString() ?? null,
    sentAt: d.sentAt?.toISOString() ?? null,
    followUpDays: d.followUpDays,
    createdAt: d.createdAt.toISOString(),
    mailbox: mb ? { address: mb.address, provider: mb.provider } : null,
    command: cmd ? { rawText: cmd.rawText, detectedLanguage: cmd.detectedLanguage } : null,
    questions: d.state === "NEEDS_CLARIFICATION" ? (cmd?.clarification?.questions ?? []) : [],
    claims: claimRows
      .filter((c) => c.userDecision !== "removed")
      .map((c) => ({
        id: c.id,
        text: c.text,
        claimType: c.claimType,
        verified: c.verified,
        userDecision: c.userDecision ?? null,
        sourceType: c.sourceType,
        sourceRef: c.sourceRef,
        sourceExcerpt: c.sourceExcerpt,
      })),
    firewall: d.firewall ?? null,
    outbox: ob ? { status: ob.status, sendAt: ob.sendAt.toISOString(), lastError: ob.lastError } : null,
  };
}

export interface DraftListItem {
  id: string;
  state: DraftState;
  subject: string;
  to: Recipient[];
  sendAt: string | null;
  sentAt: string | null;
  updatedAt: string;
  command: string | null;
  language: string | null;
}

export const DRAFT_TABS: Record<string, { label: string; states: DraftState[] }> = {
  review: { label: "To review", states: ["READY_FOR_REVIEW"] },
  questions: { label: "Needs answer", states: ["NEEDS_CLARIFICATION"] },
  scheduled: { label: "Scheduled", states: ["QUEUED", "APPROVED", "RETRYING"] },
  sent: { label: "Sent", states: ["SENT"] },
  failed: { label: "Failed", states: ["FAILED", "DEAD"] },
  cancelled: { label: "Cancelled", states: ["CANCELLED"] },
};

export async function listDrafts(userId: string, states: DraftState[], limit = 50): Promise<DraftListItem[]> {
  const rows = await db()
    .select({
      id: drafts.id,
      state: drafts.state,
      subject: drafts.subject,
      to: drafts.to,
      sendAt: drafts.sendAt,
      sentAt: drafts.sentAt,
      updatedAt: drafts.updatedAt,
      command: commands.rawText,
      language: commands.detectedLanguage,
    })
    .from(drafts)
    .leftJoin(commands, eq(commands.id, drafts.commandId))
    .where(and(eq(drafts.userId, userId), inArray(drafts.state, states)))
    .orderBy(desc(drafts.updatedAt))
    .limit(limit);
  return rows.map((r) => ({
    ...r,
    sendAt: r.sendAt?.toISOString() ?? null,
    sentAt: r.sentAt?.toISOString() ?? null,
    updatedAt: r.updatedAt.toISOString(),
  }));
}
