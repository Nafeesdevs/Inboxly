import { syncContacts, UserFacingError } from "@inboxly/core";
import { and, db, eq, mailboxAccounts } from "@inboxly/db";
import { authed } from "@/lib/api";

export const POST = authed<{ id: string }>(async (_req, { user, params }) => {
  const [mb] = await db()
    .select()
    .from(mailboxAccounts)
    .where(and(eq(mailboxAccounts.id, params.id), eq(mailboxAccounts.userId, user.id)));
  if (!mb) throw new UserFacingError("Mailbox not found", 404);
  return { synced: await syncContacts(mb) };
});
