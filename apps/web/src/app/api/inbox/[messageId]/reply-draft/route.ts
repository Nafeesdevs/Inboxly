import { z } from "zod";
import { createReplyDraft } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";

const Body = z.object({ body: z.string().min(1).max(8000), tone: z.enum(["formal", "neutral", "friendly"]).default("neutral") });

export const POST = authed<{ messageId: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Body);
  return { draftId: await createReplyDraft(user.id, { messageId: params.messageId, body: body.body, tone: body.tone }) };
});
