import { and, contacts, db, eq, sql, type Contact, type MailboxAccount } from "@inboxly/db";
import type { Recipient } from "@inboxly/shared";
import { getProviderFor } from "../mailboxes";
import { buildSearchBlob, resolveMention, resolveWithProvenance, type ContactLike, type MentionResolution } from "./match";
import { phoneticKey, transliterate } from "./transliterate";

export async function syncContacts(mailbox: MailboxAccount): Promise<number> {
  const provider = await getProviderFor(mailbox);
  const list = await provider.listContacts(3000);
  let n = 0;
  for (const c of list) {
    const blob = buildSearchBlob(c.name, [], [], c.email);
    await db()
      .insert(contacts)
      .values({ userId: mailbox.userId, name: c.name, email: c.email, searchBlob: blob, source: mailbox.provider })
      .onConflictDoNothing({ target: [contacts.userId, contacts.email] });
    n++;
  }
  return n;
}

export async function upsertContact(
  userId: string,
  input: { name: string; email: string; aliases?: string[]; relationship?: Contact["relationship"]; toneProfile?: Contact["toneProfile"] },
): Promise<Contact> {
  const aliases = (input.aliases ?? []).map((a) => a.trim()).filter(Boolean);
  const translits = aliases.map(transliterate).filter((t, i) => t !== aliases[i]);
  const blob = buildSearchBlob(input.name, aliases, translits, input.email);
  const values = {
    userId,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    aliases,
    transliterations: translits,
    searchBlob: blob,
    relationship: input.relationship ?? null,
    toneProfile: input.toneProfile ?? null,
    source: "manual" as const,
  };
  const [row] = await db()
    .insert(contacts)
    .values(values)
    .onConflictDoUpdate({ target: [contacts.userId, contacts.email], set: { ...values, source: undefined } })
    .returning();
  return row!;
}

/** Narrow the candidate set in Postgres (pg_trgm), then score precisely in code. */
async function loadCandidates(userId: string, mention: string): Promise<Contact[]> {
  const raw = mention.replace(/^@/, "").replace(/[._-]+/g, " ").toLowerCase();
  const key = phoneticKey(raw);
  return db()
    .select()
    .from(contacts)
    .where(
      and(
        eq(contacts.userId, userId),
        sql`(${contacts.relationship} IS NOT NULL
             OR word_similarity(${raw}, ${contacts.searchBlob}) > 0.3
             OR word_similarity(${key}, ${contacts.searchBlob}) > 0.3
             OR ${contacts.email} = ${raw})`,
      ),
    )
    .orderBy(sql`greatest(word_similarity(${raw}, ${contacts.searchBlob}), word_similarity(${key}, ${contacts.searchBlob})) DESC`)
    .limit(50);
}

const toLike = (c: Contact): ContactLike => ({
  id: c.id,
  name: c.name,
  email: c.email,
  aliases: [...c.aliases, ...c.transliterations],
  relationship: c.relationship,
  sendCount: c.sendCount,
});

export interface RecipientResolution {
  recipients: Recipient[];
  pending: MentionResolution[];
}

/**
 * answers: clarification answers keyed `recipient:<mention>` → chosen/typed email address.
 * An answer is something the user picked or typed, so it is trusted as user-provided.
 */
export async function resolveRecipients(
  userId: string,
  mentions: string[],
  answers: Record<string, string> = {},
  userText = "",
): Promise<RecipientResolution> {
  const recipients: Recipient[] = [];
  const pending: MentionResolution[] = [];
  for (const mention of mentions) {
    const answered = answers[`recipient:${mention}`];
    if (answered) {
      const r = resolveMention(answered, []);
      if (r.kind === "resolved") {
        const known = await db()
          .select()
          .from(contacts)
          .where(and(eq(contacts.userId, userId), eq(contacts.email, r.recipient.email)))
          .limit(1);
        recipients.push(known[0] ? { name: known[0].name, email: known[0].email, contactId: known[0].id, resolvedBy: "contact_exact" } : r.recipient);
        continue;
      }
    }
    const candidates = (await loadCandidates(userId, mention)).map(toLike);
    const res = resolveWithProvenance(mention, candidates, [userText, ...Object.values(answers)].join("\n"));
    if (res.kind === "resolved") recipients.push({ ...res.recipient, mention });
    else pending.push(res);
  }
  const unique = [...new Map(recipients.map((r) => [r.email, r])).values()];
  return { recipients: unique, pending };
}

export async function knownContactEmails(userId: string): Promise<Set<string>> {
  const rows = await db().select({ email: contacts.email }).from(contacts).where(eq(contacts.userId, userId));
  return new Set(rows.map((r) => r.email.toLowerCase()));
}

export async function previouslyEmailed(userId: string): Promise<Set<string>> {
  const rows = await db()
    .select({ email: contacts.email })
    .from(contacts)
    .where(and(eq(contacts.userId, userId), sql`${contacts.sendCount} > 0`));
  return new Set(rows.map((r) => r.email.toLowerCase()));
}
