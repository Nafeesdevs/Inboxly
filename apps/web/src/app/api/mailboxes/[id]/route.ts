import { disconnectMailbox } from "@inboxly/core";
import { authed } from "@/lib/api";

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  return disconnectMailbox(user.id, params.id);
});
