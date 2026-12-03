import { and, db, drafts, eq, followups, mailboxAccounts } from "@inboxly/db";
import { notify } from "../audit";
import { getProviderFor } from "../mailboxes";

/**
 * Follow-up reminders. With send-only scopes Inboxly can't read the inbox, so it
 * reminds you to check. If you opted into inbox-read scope, it checks the thread
 * and stays quiet when a reply already arrived.
 */
export async function checkFollowup(followupId: string): Promise<"replied" | "reminded" | "skipped"> {
  const [fu] = await db().select().from(followups).where(and(eq(followups.id, followupId), eq(followups.status, "pending")));
  if (!fu) return "skipped";
  const [draft] = await db().select().from(drafts).where(eq(drafts.id, fu.draftId));
  if (!draft || draft.state !== "SENT") return "skipped";

  const names = draft.to.map((r) => r.name.split(" ")[0]).join(", ");
  const [mailbox] = draft.mailboxId ? await db().select().from(mailboxAccounts).where(eq(mailboxAccounts.id, draft.mailboxId)) : [];

  if (mailbox && draft.threadId && draft.providerMessageId) {
    try {
      const provider = await getProviderFor(mailbox);
      if (provider.countRepliesInThread) {
        const replies = await provider.countRepliesInThread(draft.threadId, draft.providerMessageId);
        if (replies > 0) {
          await db().update(followups).set({ status: "replied" }).where(eq(followups.id, fu.id));
          return "replied";
        }
        await notify({
          userId: fu.userId,
          kind: "follow_up",
          title: `No reply from ${names} yet`,
          body: `"${draft.subject}" has had no reply. Want Inboxly to draft a polite follow-up?`,
          link: `/app?followup=${draft.id}`,
        });
        await db().update(followups).set({ status: "reminded" }).where(eq(followups.id, fu.id));
        return "reminded";
      }
    } catch {
      /* fall through to a plain reminder */
    }
  }

  await notify({
    userId: fu.userId,
    kind: "follow_up",
    title: `Follow up with ${names}?`,
    body: `You asked to be reminded about "${draft.subject}". Did ${names} reply? If not, Inboxly can draft a follow-up.`,
    link: `/app?followup=${draft.id}`,
  });
  await db().update(followups).set({ status: "reminded" }).where(eq(followups.id, fu.id));
  return "reminded";
}
