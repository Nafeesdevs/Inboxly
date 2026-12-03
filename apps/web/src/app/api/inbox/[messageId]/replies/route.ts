import { z } from "zod";
import { getSmartReplies } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";

const Body = z.object({ language: z.string().min(2).max(12).default("en"), tone: z.enum(["formal", "neutral", "friendly"]).default("neutral") });

export const POST = authed<{ messageId: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Body);
  return getSmartReplies(user.id, params.messageId, body);
});
