import { undoSend, UserFacingError } from "@inboxly/core";
import { authed } from "@/lib/api";
import { getDraftView } from "@/lib/views";

export const POST = authed<{ id: string }>(async (_req, { user, params }) => {
  const { undone } = await undoSend({ userId: user.id, draftId: params.id });
  if (!undone) throw new UserFacingError("Too late to undo — it's already on its way.", 409);
  return getDraftView(user.id, params.id);
});
