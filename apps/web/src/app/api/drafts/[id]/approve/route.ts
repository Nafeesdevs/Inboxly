import { z } from "zod";
import { approveDraft } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { getDraftView } from "@/lib/views";

const Body = z.object({ acknowledgedRules: z.array(z.string().max(60)).max(30).default([]) });

export const POST = authed<{ id: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Body);
  const res = await approveDraft({ userId: user.id, draftId: params.id, acknowledgedRules: body.acknowledgedRules });
  return { ...(await getDraftView(user.id, params.id)), undoUntil: res.undoUntil.toISOString() };
});
