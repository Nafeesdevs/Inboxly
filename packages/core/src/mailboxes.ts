import { and, db, eq, mailboxAccounts, type MailboxAccount } from "@inboxly/db";
import { createProvider, ProviderError, refreshAccessToken, type MailProvider, type TokenSet } from "@inboxly/providers";
import { decryptSecret, encryptSecret, logger, type ProviderId } from "@inboxly/shared";
import { audit, notify } from "./audit";

const REFRESH_MARGIN_MS = 2 * 60 * 1000;
const inflight = new Map<string, Promise<string>>();

export async function saveMailbox(opts: { userId: string; provider: ProviderId; address: string; tokens: TokenSet }): Promise<MailboxAccount> {
  const values = {
    userId: opts.userId,
    provider: opts.provider,
    address: opts.address.toLowerCase(),
    accessTokenEnc: encryptSecret(opts.tokens.accessToken),
    refreshTokenEnc: opts.tokens.refreshToken ? encryptSecret(opts.tokens.refreshToken) : null,
    tokenExpiresAt: opts.tokens.expiresAt,
    scopes: opts.tokens.scopes,
    status: "connected" as const,
    lastError: null,
  };
  const [row] = await db()
    .insert(mailboxAccounts)
    .values(values)
    .onConflictDoUpdate({
      target: [mailboxAccounts.userId, mailboxAccounts.provider, mailboxAccounts.address],
      set: { ...values, refreshTokenEnc: values.refreshTokenEnc ?? undefined },
    })
    .returning();
  await audit({ userId: opts.userId, actor: "user", action: "mailbox.connected", entityType: "mailbox", entityId: row!.id, data: { provider: opts.provider } });
  return row!;
}

/**
 * Returns a valid access token, refreshing it shortly before expiry.
 * Concurrent callers for the same mailbox share one refresh (no token stampede).
 */
export async function getAccessToken(account: MailboxAccount): Promise<string> {
  if (account.provider === "demo") return "demo";
  const expiresAt = account.tokenExpiresAt?.getTime() ?? 0;
  if (expiresAt - Date.now() > REFRESH_MARGIN_MS) return decryptSecret(account.accessTokenEnc);

  const existing = inflight.get(account.id);
  if (existing) return existing;

  const p = (async () => {
    if (!account.refreshTokenEnc) {
      await markNeedsReconnect(account, "No refresh token stored");
      throw new ProviderError("Mailbox needs to be reconnected", "auth");
    }
    try {
      const t = await refreshAccessToken(account.provider as "google" | "microsoft", decryptSecret(account.refreshTokenEnc));
      await db()
        .update(mailboxAccounts)
        .set({
          accessTokenEnc: encryptSecret(t.accessToken),
          refreshTokenEnc: t.refreshToken ? encryptSecret(t.refreshToken) : account.refreshTokenEnc,
          tokenExpiresAt: t.expiresAt,
          status: "connected",
          lastError: null,
          lastSyncAt: new Date(),
        })
        .where(eq(mailboxAccounts.id, account.id));
      return t.accessToken;
    } catch (err) {
      if (err instanceof ProviderError && err.kind === "auth") await markNeedsReconnect(account, err.message);
      throw err;
    }
  })().finally(() => inflight.delete(account.id));

  inflight.set(account.id, p);
  return p;
}

export async function markNeedsReconnect(account: MailboxAccount, reason: string): Promise<void> {
  if (account.status === "needs_reconnect") return;
  await db().update(mailboxAccounts).set({ status: "needs_reconnect", lastError: reason }).where(eq(mailboxAccounts.id, account.id));
  await notify({
    userId: account.userId,
    kind: "reconnect_needed",
    title: `Reconnect ${account.address}`,
    body: `Inboxly lost access to ${account.address}. Scheduled emails from this mailbox are paused until you reconnect.`,
    link: "/settings",
  });
  logger.warn({ mailboxId: account.id, reason }, "mailbox needs reconnect");
}

export async function getProviderFor(account: MailboxAccount): Promise<MailProvider> {
  if (account.status === "revoked") throw new ProviderError("Mailbox was disconnected", "permanent");
  const token = await getAccessToken(account);
  return createProvider(account.provider, token, account.scopes);
}

export async function getDefaultMailbox(userId: string): Promise<MailboxAccount | null> {
  const rows = await db()
    .select()
    .from(mailboxAccounts)
    .where(and(eq(mailboxAccounts.userId, userId), eq(mailboxAccounts.status, "connected")))
    .orderBy(mailboxAccounts.createdAt);
  return rows[0] ?? null;
}
