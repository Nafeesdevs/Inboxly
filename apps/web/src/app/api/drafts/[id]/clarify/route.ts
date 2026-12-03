import { z } from "zod";
import { answerClarification } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { getDraftView } from "@/lib/views";

const Body = z.object({ answers: z.record(z.string().max(120), z.string().max(300)) });

export const POST = authed<{ id: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Body);
  await answerClarification({ userId: user.id, draftId: params.id, answers: body.answers });
  return getDraftView(user.id, params.id);
});
