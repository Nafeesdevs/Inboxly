import { z } from "zod";
import { cancelDraft, updateDraftContent } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { getDraftView } from "@/lib/views";

export const GET = authed<{ id: string }>(async (_req, { user, params }) => getDraftView(user.id, params.id));

const Patch = z.object({
  subject: z.string().max(200).optional(),
  body: z.string().min(1).max(20000).optional(),
});

export const PATCH = authed<{ id: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Patch);
  await updateDraftContent({ userId: user.id, draftId: params.id, subject: body.subject, body: body.body });
  return getDraftView(user.id, params.id);
});

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  await cancelDraft({ userId: user.id, draftId: params.id });
  return getDraftView(user.id, params.id);
});
