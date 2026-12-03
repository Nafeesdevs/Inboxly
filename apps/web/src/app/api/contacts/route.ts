import { upsertContact } from "@inboxly/core";
import { and, asc, contacts, db, eq, sql } from "@inboxly/db";
import { authed, readJson } from "@/lib/api";
import { ContactInput } from "@/lib/schemas";

export const GET = authed(async (req, { user }) => {
  const q = req.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const where = q
    ? and(eq(contacts.userId, user.id), sql`(${contacts.searchBlob} ILIKE ${`%${q}%`} OR ${contacts.email} ILIKE ${`%${q}%`})`)
    : eq(contacts.userId, user.id);
  const rows = await db().select().from(contacts).where(where).orderBy(sql`${contacts.sendCount} DESC`, asc(contacts.name)).limit(300);
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    email: c.email,
    aliases: c.aliases,
    relationship: c.relationship,
    toneProfile: c.toneProfile,
    sendCount: c.sendCount,
    source: c.source,
  }));
});

export const POST = authed(async (req, { user }) => {
  const body = await readJson(req, ContactInput);
  return upsertContact(user.id, body);
});
