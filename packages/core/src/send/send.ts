import { and, db, drafts, eq, followups, inArray, lt, mailboxAccounts, outbox, sql, uploads, users } from "@inboxly/db";
import { ProviderError, type OutgoingAttachment } from "@inboxly/providers";
import { logger } from "@inboxly/shared";
import { audit, notify } from "../audit";
import { getStorage } from "../files/storage";
import { bumpContactStats, storeStyleExample } from "../learning/style";
import { getProviderFor, markNeedsReconnect } from "../mailboxes";
import { verifyAndGuard } from "../pipeline/run";
import { enqueueFollowup, enqueueLearn } from "../queue";

export type SendOutcome =
  | { kind: "sent"; providerMessageId: string }
  | { kind: "skipped"; reason: string }
  | { kind: "blocked"; reason: string };

/** Thrown for failures that must NOT be retried (auth lost, firewall block, permanent rejection). */
export class PermanentSendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentSendError";
  }
}

/**
 * Executes one outbox row. Safe to call many times for the same row:
 *  - the row is claimed atomically (pending|failed → sending); a second worker gets nothing
 *  - a 'sent' or 'cancelled' row is a no-op
 * Preference is at-most-once: if a send is interrupted after the provider may have
 * accepted it, the sweeper marks it "uncertain" and asks the user instead of resending.
 */
export async function performSend(outboxId: string): Promise<SendOutcome> {
  const claimed = await db()
    .update(outbox)
    .set({ status: "sending", attempts: sql`${outbox.attempts} + 1`, updatedAt: new Date() })
    .where(and(eq(outbox.id, outboxId), inArray(outbox.status, ["pending", "failed"])))
    .returning();
  const row = claimed[0];
  if (!row) {
    const [existing] = await db().select().from(outbox).where(eq(outbox.id, outboxId));
    return { kind: "skipped", reason: existing ? `outbox is ${existing.status}` : "outbox row not found" };
  }

  const [draft] = await db().select().from(drafts).where(eq(drafts.id, row.draftId));
  if (!draft) throw new PermanentSendError("Draft disappeared");
  const [user] = await db().select().from(users).where(eq(users.id, draft.userId));
  const [mailbox] = draft.mailboxId ? await db().select().from(mailboxAccounts).where(eq(mailboxAccounts.id, draft.mailboxId)) : [];

  const fail = async (reason: string, permanent: boolean) => {
    await db().update(outbox).set({ status: permanent ? "dead" : "failed", lastError: reason.slice(0, 500), updatedAt: new Date() }).where(eq(outbox.id, row.id));
    await db().update(drafts).set({ state: permanent ? "FAILED" : "RETRYING", updatedAt: new Date() }).where(eq(drafts.id, draft.id));
    if (permanent) {
      await notify({ userId: draft.userId, kind: "send_failed", title: `Not sent: ${draft.subject}`, body: reason, link: `/app/drafts/${draft.id}` });
    }
    await audit({ userId: draft.userId, actor: "worker", action: permanent ? "send.failed" : "send.retrying", entityType: "draft", entityId: draft.id, data: { reason } });
  };

  if (!mailbox || mailbox.status !== "connected") {
    await fail("The mailbox is disconnected. Reconnect it in Settings, then send again.", true);
    throw new PermanentSendError("mailbox not connected");
  }

  // Defense in depth: the firewall runs once more at send time.
  const fw = await verifyAndGuard({ draftId: draft.id, userEdits: [], rerunFactLock: false });
  if (!fw.passed) {
    const reason = fw.findings.find((f) => f.severity === "block")!.message;
    await fail(`Blocked at send time: ${reason}`, true);
    return { kind: "blocked", reason };
  }

  try {
    const attachments: OutgoingAttachment[] = [];
    if (draft.attachments.length) {
      const rows = await db().select().from(uploads).where(inArray(uploads.id, draft.attachments.map((a) => a.uploadId)));
      for (const a of draft.attachments) {
        const up = rows.find((r) => r.id === a.uploadId);
        if (!up) throw new PermanentSendError(`Attachment ${a.filename} expired. Re-upload it and send again.`);
        attachments.push({ filename: a.filename, mimeType: a.mimeType, content: await getStorage().get(up.storageKey) });
      }
    }

    const provider = await getProviderFor(mailbox);
    const result = await provider.send({
      from: { name: user?.name ?? null, email: mailbox.address },
      to: draft.to.map((r) => ({ name: r.name, email: r.email })),
      cc: draft.cc.map((r) => ({ name: r.name, email: r.email })),
      subject: draft.subject,
      bodyText: draft.bodyText,
      attachments,
      threadId: draft.threadId ?? undefined,
      inReplyToMessageId: draft.inReplyToHeader ?? undefined,
      replyToProviderMessageId: draft.replyToProviderId ?? undefined,
    });

    const now = new Date();
    await db().update(outbox).set({ status: "sent", providerMessageId: result.providerMessageId, lastError: null, updatedAt: now }).where(eq(outbox.id, row.id));
    await db()
      .update(drafts)
      .set({ state: "SENT", sentAt: now, providerMessageId: result.providerMessageId, threadId: result.threadId, updatedAt: now })
      .where(eq(drafts.id, draft.id));

    const contactIds = [...draft.to, ...draft.cc].map((r) => r.contactId).filter((x): x is string => !!x);
    await bumpContactStats(draft.userId, contactIds);
    await storeStyleExample(draft.userId, contactIds[0] ?? null, draft.bodyText);
    if (draft.aiBodyText) await enqueueLearn(draft.id);

    if (draft.followUpDays) {
      const checkAt = new Date(now.getTime() + draft.followUpDays * 86_400_000);
      const [fu] = await db().insert(followups).values({ draftId: draft.id, userId: draft.userId, checkAt }).returning();
      await enqueueFollowup(fu!.id, checkAt.getTime() - now.getTime());
    }

    await audit({
      userId: draft.userId,
      actor: "worker",
      action: "send.sent",
      entityType: "draft",
      entityId: draft.id,
      data: { provider: mailbox.provider, providerMessageId: result.providerMessageId, recipients: draft.to.length + draft.cc.length },
    });
    return { kind: "sent", providerMessageId: result.providerMessageId };
  } catch (err) {
    if (err instanceof PermanentSendError) {
      await fail(err.message, true);
      throw err;
    }
    if (err instanceof ProviderError) {
      if (err.kind === "auth") {
        await markNeedsReconnect(mailbox, err.message);
        await fail("Inboxly lost access to your mailbox. Reconnect it in Settings, then send again.", true);
        throw new PermanentSendError(err.message);
      }
      if (err.kind === "permanent") {
        await fail(`The provider rejected this email: ${err.message}`, true);
        throw new PermanentSendError(err.message);
      }
    }
    await fail((err as Error).message, false);
    throw err; // retryable → BullMQ backoff
  }
}

/** Called by the worker when BullMQ has exhausted all retries. */
export async function markSendDead(outboxId: string, reason: string): Promise<void> {
  const [row] = await db().update(outbox).set({ status: "dead", lastError: reason.slice(0, 500), updatedAt: new Date() }).where(eq(outbox.id, outboxId)).returning();
  if (!row) return;
  const [draft] = await db().update(drafts).set({ state: "DEAD", updatedAt: new Date() }).where(eq(drafts.id, row.draftId)).returning();
  if (draft) {
    await notify({
      userId: draft.userId,
      kind: "send_failed",
      title: `Not sent after several tries: ${draft.subject}`,
      body: `${reason}. Open the draft to try again.`,
      link: `/app/drafts/${draft.id}`,
    });
  }
}

/**
 * Sweeper: rows stuck in 'sending' (worker crashed mid-send) are NOT resent automatically,
 * because the provider may already have delivered them. The user is asked to check.
 */
export async function sweepStuckSends(olderThanMs = 5 * 60_000): Promise<number> {
  const stuck = await db()
    .update(outbox)
    .set({ status: "dead", lastError: "Interrupted while sending — check your Sent folder before retrying.", updatedAt: new Date() })
    .where(and(eq(outbox.status, "sending"), lt(outbox.updatedAt, new Date(Date.now() - olderThanMs))))
    .returning();
  for (const row of stuck) {
    const [draft] = await db().update(drafts).set({ state: "FAILED", updatedAt: new Date() }).where(eq(drafts.id, row.draftId)).returning();
    if (draft) {
      await notify({
        userId: draft.userId,
        kind: "send_failed",
        title: `Check your Sent folder: ${draft.subject}`,
        body: "Sending was interrupted. It may or may not have gone out — Inboxly won't resend automatically.",
        link: `/app/drafts/${draft.id}`,
      });
    }
    logger.warn({ outboxId: row.id }, "stuck send marked uncertain");
  }
  return stuck.length;
}
