import { z } from "zod";
import { and, db, desc, eq, inArray, isNull, notifications } from "@inboxly/db";
import { authed, readJson } from "@/lib/api";

export const GET = authed(async (_req, { user }) => {
  const rows = await db().select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(30);
  return {
    unread: rows.filter((r) => !r.readAt).length,
    items: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, read: !!r.readAt, createdAt: r.createdAt.toISOString() })),
  };
});

export const POST = authed(async (req, { user }) => {
  const { ids } = await readJson(req, z.object({ ids: z.array(z.uuid()).max(100).optional() }));
  await db()
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt), ids?.length ? inArray(notifications.id, ids) : undefined));
  return { ok: true };
});
