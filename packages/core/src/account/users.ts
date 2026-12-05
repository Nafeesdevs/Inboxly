import { randomUUID } from "node:crypto";
import { and, db, eq, users, type User } from "@inboxly/db";
import { DEMO_CONTACTS, type ProviderProfile } from "@inboxly/providers";
import type { ProviderId } from "@inboxly/shared";
import { audit } from "../audit";
import { upsertContact } from "../contacts/service";
import { saveMailbox } from "../mailboxes";
import { seedDemoHistory } from "./demo-seed";

export async function upsertUserFromLogin(provider: ProviderId, profile: ProviderProfile): Promise<User> {
  const existing = await db()
    .select()
    .from(users)
    .where(and(eq(users.authProvider, provider), eq(users.authSubject, profile.subject)));
  if (existing[0]) {
    const [u] = await db()
      .update(users)
      .set({ name: existing[0].name ?? profile.name, avatarUrl: profile.avatarUrl ?? existing[0].avatarUrl })
      .where(eq(users.id, existing[0].id))
      .returning();
    return u!;
  }
  // Same email signing in with the other provider → same account
  const byEmail = await db().select().from(users).where(eq(users.email, profile.email));
  if (byEmail[0]) return byEmail[0];

  const [u] = await db()
    .insert(users)
    .values({ email: profile.email, name: profile.name, avatarUrl: profile.avatarUrl, authProvider: provider, authSubject: profile.subject })
    .returning();
  await audit({ userId: u!.id, actor: "user", action: "user.created", entityType: "user", entityId: u!.id, data: { provider } });
  return u!;
}

export async function getUserById(id: string): Promise<User | null> {
  const [u] = await db().select().from(users).where(eq(users.id, id));
  return u ?? null;
}

export async function updateUserSettings(
  userId: string,
  input: Partial<Pick<User, "name" | "timezone" | "defaultOutputLanguage" | "signature">>,
): Promise<User> {
  if (input.timezone) {
    try {
      new Intl.DateTimeFormat("en", { timeZone: input.timezone });
    } catch {
      throw new Error("Unknown timezone");
    }
  }
  const [u] = await db().update(users).set(input).where(eq(users.id, userId)).returning();
  return u!;
}

/**
 * Creates a throwaway demo account with a sandbox mailbox and realistic contacts,
 * so anyone (e.g. a recruiter) can try every feature without connecting Gmail.
 */
export async function createDemoAccount(): Promise<User> {
  const id = randomUUID().slice(0, 8);
  const [user] = await db()
    .insert(users)
    .values({
      email: `demo-${id}@inboxly.demo`,
      name: "Demo User",
      authProvider: "demo",
      authSubject: id,
      signature: "Demo User\nInboxly AI (sandbox)",
    })
    .returning();

  const mailbox = await saveMailbox({
    userId: user!.id,
    provider: "demo",
    address: `you.${id}@acme-demo.com`,
    tokens: { accessToken: "demo", refreshToken: null, expiresAt: new Date(Date.now() + 365 * 86_400_000), scopes: ["demo.send"] },
  });

  for (const c of DEMO_CONTACTS) {
    await upsertContact(user!.id, {
      name: c.name,
      email: c.email,
      aliases: c.aliases ?? [],
      relationship: c.relationship ?? null,
      toneProfile: c.relationship === "friend" ? { formality: "casual", greeting: "Hey", signoff: "Cheers," } : c.relationship === "manager" ? { formality: "formal" } : null,
    });
  }
  await seedDemoHistory(user!.id, mailbox.id);
  return user!;
}
