import { commands, db, drafts, eq, users, type MailboxAccount, type Plan } from "@inboxly/db";
import { getLlm, looksLikeInjection, type InboxSummaryOutput, type Tone } from "@inboxly/llm";
import type { InboxMessage } from "@inboxly/providers";
import { audit } from "../audit";
import { getDefaultMailbox, getProviderFor } from "../mailboxes";
import { UserFacingError, verifyAndGuard } from "../pipeline/run";

/**
 * INBOX SUMMARY + SMART REPLY.
 * Incoming email is untrusted. It's only ever read by the quarantined summariser (no tools,
 * schema-only output). Bodies are fetched live and never stored — except the one email you
 * reply to, kept on that draft as Fact-Lock evidence and deleted with your account.
 */

export function canReadInbox(mb: Pick<MailboxAccount, "provider" | "scopes">): boolean {
  if (mb.provider === "demo") return true;
  return mb.scopes.some((s) => /gmail\.readonly$|Mail\.Read/i.test(s));
}

export interface InboxItem {
  id: string;
  from: { name: string; email: string };
  subject: string;
  receivedAt: string;
  summary: string;
  priority: "high" | "normal" | "low";
  needsReply: boolean;
  category: InboxSummaryOutput["items"][number]["category"];
  warning: string | null;
}

export type InboxSummary =
  | { status: "no_mailbox" }
  | { status: "needs_permission"; provider: string; address: string }
  | { status: "ok"; address: string; provider: string; language: string; generatedAt: string; overview: string; items: InboxItem[] };

const PHISHING_RE = /\b(verify your (account|password)|password (expires|reset)|otp|kyc (update|pending)|account (will be )?(suspended|blocked)|click (here|below) (now|immediately))\b/i;

/** Deterministic backstop: never trust the model alone to spot phishing/injection. */
export function isSuspiciousEmail(m: Pick<InboxMessage, "subject" | "text">): boolean {
  const text = `${m.subject}\n${m.text}`;
  return text.split(/\n/).some((l) => looksLikeInjection(l)) || PHISHING_RE.test(text);
}

const cache = new Map<string, { at: number; value: InboxSummary }>();

export async function getInboxSummary(userId: string, opts: { language: string; hours?: number; refresh?: boolean }): Promise<InboxSummary> {
  const mailbox = await getDefaultMailbox(userId);
  if (!mailbox) return { status: "no_mailbox" };
  if (!canReadInbox(mailbox)) return { status: "needs_permission", provider: mailbox.provider, address: mailbox.address };

  const key = `${userId}:${opts.language}:${opts.hours ?? 24}`;
  const hit = cache.get(key);
  if (!opts.refresh && hit && Date.now() - hit.at < 3 * 60_000) return hit.value;

  const provider = await getProviderFor(mailbox);
  if (!provider.listInbox) return { status: "needs_permission", provider: mailbox.provider, address: mailbox.address };
  const messages = await provider.listInbox({ limit: 25, sinceHours: opts.hours ?? 24 });
  const [user] = await db().select().from(users).where(eq(users.id, userId));

  const result = messages.length
    ? await getLlm().summarizeInbox({
        messages: messages.map((m) => ({ id: m.id, fromName: m.from.name, fromEmail: m.from.email, subject: m.subject, receivedAt: m.receivedAt, text: m.text })),
        language: opts.language,
        nowIso: new Date().toISOString(),
        userName: user?.name ?? "you",
      })
    : { overview: "No new emails.", items: [] };

  const items: InboxItem[] = messages.map((m) => {
    const ai = result.items.find((i) => i.id === m.id);
    const suspicious = isSuspiciousEmail(m) || ai?.category === "suspicious";
    return {
      id: m.id,
      from: m.from,
      subject: m.subject,
      receivedAt: m.receivedAt,
      summary: ai?.summary ?? m.text.slice(0, 160),
      priority: suspicious ? "low" : (ai?.priority ?? "normal"),
      needsReply: suspicious ? false : (ai?.needsReply ?? false),
      category: suspicious ? "suspicious" : (ai?.category ?? "fyi"),
      warning: suspicious ? (ai?.warning ?? "Looks like phishing or contains instructions aimed at AI. Don't click links or share codes.") : null,
    };
  });
  const order = { high: 0, normal: 1, low: 2 };
  items.sort((a, b) => order[a.priority] - order[b.priority] || b.receivedAt.localeCompare(a.receivedAt));

  const value: InboxSummary = {
    status: "ok",
    address: mailbox.address,
    provider: mailbox.provider,
    language: opts.language,
    generatedAt: new Date().toISOString(),
    overview: result.overview,
    items,
  };
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function loadMessage(userId: string, messageId: string): Promise<{ mailbox: MailboxAccount; message: InboxMessage }> {
  const mailbox = await getDefaultMailbox(userId);
  if (!mailbox || !canReadInbox(mailbox)) throw new UserFacingError("Inbox reading isn't enabled for this mailbox.");
  const provider = await getProviderFor(mailbox);
  if (!provider.getMessage) throw new UserFacingError("Inbox reading isn't enabled for this mailbox.");
  return { mailbox, message: await provider.getMessage(messageId) };
}

export async function getSmartReplies(userId: string, messageId: string, opts: { language: string; tone: Tone }) {
  const { message } = await loadMessage(userId, messageId);
  if (isSuspiciousEmail(message)) throw new UserFacingError("This email looks like phishing, so Inboxly won't draft a reply to it.");
  const [user] = await db().select().from(users).where(eq(users.id, userId));
  const out = await getLlm().suggestReplies({
    message: { id: message.id, fromName: message.from.name, fromEmail: message.from.email, subject: message.subject, receivedAt: message.receivedAt, text: message.text },
    language: opts.language,
    tone: opts.tone,
    senderName: user?.name?.split(" ")[0] ?? "Me",
    signature: user?.signature ?? null,
  });
  return { message: { id: message.id, from: message.from, subject: message.subject, receivedAt: message.receivedAt, text: message.text }, replies: out.replies };
}

/**
 * Turns a chosen smart reply into a normal draft. The reply recipient is the original sender
 * (resolvedBy "reply_to_sender"), the email being answered becomes Fact-Lock evidence, and the
 * draft goes through the same Fact-Lock + Send Firewall + approval as everything else.
 */
export async function createReplyDraft(userId: string, opts: { messageId: string; body: string; tone: Tone }): Promise<string> {
  const { mailbox, message } = await loadMessage(userId, opts.messageId);
  if (isSuspiciousEmail(message)) throw new UserFacingError("This email looks like phishing, so Inboxly won't reply to it.");
  if (!message.from.email) throw new UserFacingError("This email has no sender address to reply to.");

  const subject = /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`;
  const plan: Plan = {
    action: "reply",
    recipientMentions: [message.from.email],
    ccMentions: [],
    subjectHint: subject,
    bodyPoints: [],
    dateIso: null,
    sendAtIso: null,
    tone: opts.tone === "friendly" ? "casual" : opts.tone,
    outputLanguage: "en",
    attachUploadIds: [],
    fileInstruction: { mode: "none", n: null },
    followUpDays: null,
    ambiguities: [],
  };
  const [cmd] = await db()
    .insert(commands)
    .values({ userId, rawText: `Reply to ${message.from.name}: "${message.subject}"`, detectedLanguage: "en", languageConfidence: 1, plan, status: "drafted" })
    .returning();
  const body = opts.body.slice(0, 8000);
  const [draft] = await db()
    .insert(drafts)
    .values({
      userId,
      commandId: cmd!.id,
      mailboxId: mailbox.id,
      state: "DRAFTING",
      to: [{ name: message.from.name, email: message.from.email, resolvedBy: "reply_to_sender" }],
      subject,
      bodyText: body,
      aiBodyText: body,
      tone: opts.tone,
      threadId: message.threadId,
      replyToEmail: message.from.email,
      inReplyToHeader: message.messageIdHeader,
      replyToProviderId: message.id,
      threadContext: `From: ${message.from.name} <${message.from.email}>\nSubject: ${message.subject}\n\n${message.text}`.slice(0, 6000),
    })
    .returning();
  await verifyAndGuard({ draftId: draft!.id, userEdits: [] });
  await audit({ userId, actor: "user", action: "reply.drafted", entityType: "draft", entityId: draft!.id });
  return draft!.id;
}
