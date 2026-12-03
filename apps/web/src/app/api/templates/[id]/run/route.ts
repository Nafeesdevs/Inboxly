import { runTemplate } from "@inboxly/core";
import { authed } from "@/lib/api";
import { getDraftView } from "@/lib/views";

/** "Use now": runs the template through the normal pipeline and returns the draft for review. */
export const POST = authed<{ id: string }>(async (_req, { user, params }) => {
  const result = await runTemplate(user.id, params.id);
  return getDraftView(user.id, result.draftId);
});
