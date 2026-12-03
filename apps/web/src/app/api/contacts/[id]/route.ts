import { upsertContact, UserFacingError } from "@inboxly/core";
import { and, contacts, db, eq } from "@inboxly/db";
import { authed, readJson } from "@/lib/api";
import { ContactInput } from "@/lib/schemas";

export const PATCH = authed<{ id: string }>(async (req, { user, params }) => {
  const [existing] = await db()
    .select()
    .from(contacts)
    .where(and(eq(contacts.id, params.id), eq(contacts.userId, user.id)));
  if (!existing) throw new UserFacingError("Contact not found", 404);
  const body = await readJson(req, ContactInput.partial());
  return upsertContact(user.id, {
    name: body.name ?? existing.name,
    email: existing.email,
    aliases: body.aliases ?? existing.aliases,
    relationship: body.relationship === undefined ? existing.relationship : body.relationship,
    toneProfile: body.toneProfile === undefined ? existing.toneProfile : body.toneProfile,
  });
});

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  await db()
    .delete(contacts)
    .where(and(eq(contacts.id, params.id), eq(contacts.userId, user.id)));
  return { ok: true };
});
