import { z } from "zod";
import { decideClaim } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { getDraftView } from "@/lib/views";

const Body = z.object({ decision: z.enum(["approved", "removed"]) });

export const POST = authed<{ id: string; claimId: string }>(async (req, { user, params }) => {
  const body = await readJson(req, Body);
  await decideClaim({ userId: user.id, draftId: params.id, claimId: params.claimId, decision: body.decision });
  return getDraftView(user.id, params.id);
});
