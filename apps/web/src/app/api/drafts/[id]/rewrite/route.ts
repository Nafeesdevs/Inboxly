import { z } from "zod";
import { rewriteDraft } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { getDraftView } from "@/lib/views";

const Body = z.object({ tone: z.enum(["formal", "neutral", "friendly"]), length: z.enum(["normal", "short"]) });

export const POST = authed<{ id: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Body);
  await rewriteDraft({ userId: user.id, draftId: params.id, tone: body.tone, length: body.length });
  return getDraftView(user.id, params.id);
});
