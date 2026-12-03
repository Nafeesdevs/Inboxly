import { z } from "zod";
import { and, db, eq, styleRules } from "@inboxly/db";
import { authed, readJson } from "@/lib/api";

export const PATCH = authed<{ id: string }>(async (req, { user, params }) => {
  const { active } = await readJson(req, z.object({ active: z.boolean() }));
  await db()
    .update(styleRules)
    .set({ active, updatedAt: new Date() })
    .where(and(eq(styleRules.id, params.id), eq(styleRules.userId, user.id)));
  return { ok: true };
});

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  await db()
    .delete(styleRules)
    .where(and(eq(styleRules.id, params.id), eq(styleRules.userId, user.id)));
  return { ok: true };
});
