import { regenerateDraft } from "@inboxly/core";
import { authed } from "@/lib/api";
import { getDraftView } from "@/lib/views";

export const POST = authed<{ id: string }>(async (_req, { user, params }) => {
  await regenerateDraft({ userId: user.id, draftId: params.id });
  return getDraftView(user.id, params.id);
});
