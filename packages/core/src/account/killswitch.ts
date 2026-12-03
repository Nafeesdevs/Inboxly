import {
  and,
  commands,
  contacts,
  db,
  deletionReceipts,
  drafts,
  editEvents,
  eq,
  inArray,
  mailboxAccounts,
  outbox,
  sql,
  styleExamples,
  styleRules,
  uploads,
  users,
} from "@inboxly/db";
import { revokeToken } from "@inboxly/providers";
import { decryptSecret, logger, sha256 } from "@inboxly/shared";
import { audit } from "../audit";
import { getStorage } from "../files/storage";
import { cancelSendJob } from "../queue";

/** Disconnect one mailbox: revoke at the provider, wipe tokens, cancel its queued sends. */
export async function disconnectMailbox(userId: string, mailboxId: string): Promise<{ revokedAtProvider: boolean; cancelledSends: number }> {
  const [mb] = await db().select().from(mailboxAccounts).where(and(eq(mailboxAccounts.id, mailboxId), eq(mailboxAccounts.userId, userId)));
  if (!mb) throw new Error("Mailbox not found");

  let revokedAtProvider = false;
  try {
    const token = mb.refreshTokenEnc ? decryptSecret(mb.refreshTokenEnc) : decryptSecret(mb.accessTokenEnc);
    revokedAtProvider = (await revokeToken(mb.provider, token)).revokedAtProvider;
  } catch (err) {
    logger.warn({ err, mailboxId }, "token revoke failed; deleting locally anyway");
  }

  const queued = await db()
    .select({ id: outbox.id, draftId: outbox.draftId })
    .from(outbox)
    .innerJoin(drafts, eq(drafts.id, outbox.draftId))
    .where(and(eq(drafts.mailboxId, mb.id), eq(outbox.status, "pending")));
  for (const q of queued) {
    await cancelSendJob(q.id).catch(() => false);
    await db().update(outbox).set({ status: "cancelled" }).where(eq(outbox.id, q.id));
    await db().update(drafts).set({ state: "CANCELLED" }).where(eq(drafts.id, q.draftId));
  }

  await db()
    .update(mailboxAccounts)
    .set({ status: "revoked", accessTokenEnc: "", refreshTokenEnc: null, tokenExpiresAt: null })
    .where(eq(mailboxAccounts.id, mb.id));
  await audit({ userId, actor: "user", action: "mailbox.disconnected", entityType: "mailbox", entityId: mb.id, data: { revokedAtProvider } });
  return { revokedAtProvider, cancelledSends: queued.length };
}

export interface DeletionReceipt {
  id: string;
  deletedAt: string;
  counts: Record<string, number>;
  revokedAtProvider: Record<string, boolean>;
}

/**
 * KILL SWITCH. One click: revoke every token, cancel queued sends, delete every file
 * and every row, then return a receipt of exactly what was erased.
 */
export async function deleteAccountEverything(userId: string): Promise<DeletionReceipt> {
  const [user] = await db().select().from(users).where(eq(users.id, userId));
  if (!user) throw new Error("User not found");

  const revoked: Record<string, boolean> = {};
  const mailboxes = await db().select().from(mailboxAccounts).where(eq(mailboxAccounts.userId, userId));
  for (const mb of mailboxes) {
    if (mb.status === "revoked") continue;
    const r = await disconnectMailbox(userId, mb.id).catch(() => ({ revokedAtProvider: false }));
    revoked[mb.address] = r.revokedAtProvider;
  }

  const count = async (table: typeof contacts | typeof drafts | typeof commands | typeof uploads | typeof styleRules | typeof styleExamples | typeof editEvents) => {
    const [r] = await db().select({ n: sql<number>`count(*)::int` }).from(table).where(eq((table as typeof contacts).userId, userId));
    return r?.n ?? 0;
  };
  const counts: Record<string, number> = {
    mailboxes: mailboxes.length,
    contacts: await count(contacts),
    drafts: await count(drafts),
    commands: await count(commands),
    uploads: await count(uploads),
    styleRules: await count(styleRules),
    styleExamples: await count(styleExamples),
    editEvents: await count(editEvents),
  };

  const files = await db().select({ id: uploads.id, key: uploads.storageKey }).from(uploads).where(eq(uploads.userId, userId));
  let filesDeleted = 0;
  for (const f of files) {
    await getStorage()
      .delete(f.key)
      .then(() => filesDeleted++)
      .catch((err) => logger.error({ err, key: f.key }, "file delete failed"));
  }
  counts.filesDeleted = filesDeleted;

  // Cascades remove everything owned by the user. Bumping session_version first makes any open session invalid.
  await db().update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, userId));
  await db().delete(users).where(eq(users.id, userId));

  const [receipt] = await db().insert(deletionReceipts).values({ emailHash: sha256(user.email.toLowerCase()), summary: counts }).returning();
  await audit({ userId: null, actor: "system", action: "account.deleted", entityType: "deletion_receipt", entityId: receipt!.id, data: counts });

  return { id: receipt!.id, deletedAt: receipt!.createdAt.toISOString(), counts, revokedAtProvider: revoked };
}

/** Retention: expired uploads (24h TTL) lose both the object and the row. */
export async function purgeExpiredUploads(): Promise<number> {
  const expired = await db().select().from(uploads).where(sql`${uploads.expiresAt} < now()`).limit(500);
  for (const u of expired) await getStorage().delete(u.storageKey).catch(() => undefined);
  if (expired.length) await db().delete(uploads).where(inArray(uploads.id, expired.map((u) => u.id)));
  return expired.length;
}
