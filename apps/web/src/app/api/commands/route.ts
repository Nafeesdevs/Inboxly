import { z } from "zod";
import { processCommand } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { getDraftView } from "@/lib/views";

const Body = z.object({
  text: z.string().min(1, "Type what you want to send").max(4000),
  uploadIds: z.array(z.uuid()).max(5).default([]),
});

export const POST = authed(async (req, { user }) => {
  const body = await readJson(req, Body);
  const result = await processCommand({ userId: user.id, text: body.text, uploadIds: body.uploadIds });
  return getDraftView(user.id, result.draftId);
});
