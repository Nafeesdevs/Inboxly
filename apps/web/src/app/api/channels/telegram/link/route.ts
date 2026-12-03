import { createLinkCode, telegramChatsFor, telegramConfigured, unlinkTelegram, UserFacingError } from "@inboxly/core";
import { authed } from "@/lib/api";

/** Connection status, polled by Settings while the user taps Start in Telegram. */
export const GET = authed(async (_req, { user }) => {
  return { configured: telegramConfigured(), linked: (await telegramChatsFor(user.id)).length > 0 };
});

/** One-time link (valid 10 minutes): opens the bot with /start link_<code>. */
export const POST = authed(async (_req, { user }) => {
  if (!telegramConfigured()) throw new UserFacingError("Telegram isn't set up on this server yet. Add TELEGRAM_BOT_TOKEN to .env and restart.");
  const { code, expiresAt, botUsername, url } = await createLinkCode(user.id);
  if (!url) throw new UserFacingError("Couldn't reach Telegram to look up the bot. Check TELEGRAM_BOT_TOKEN and your internet connection.");
  return { code, expiresAt: expiresAt.toISOString(), botUsername, url };
});

export const DELETE = authed(async (_req, { user }) => {
  await unlinkTelegram(user.id);
  return { ok: true };
});
