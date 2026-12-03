import { NextResponse, type NextRequest } from "next/server";
import { handleTelegramUpdate, telegramWebhookSecret } from "@inboxly/core";
import { env, logger, safeEqual } from "@inboxly/shared";

/**
 * Telegram webhook. Registered with a secret_token; Telegram echoes it in
 * X-Telegram-Bot-Api-Secret-Token, so forged requests are rejected.
 * Always answers 200 quickly so Telegram doesn't retry-storm.
 */
export async function POST(req: NextRequest) {
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!env().TELEGRAM_BOT_TOKEN || !safeEqual(got, telegramWebhookSecret())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const update = await req.json().catch(() => null);
  if (update) {
    await handleTelegramUpdate(update).catch((err) => logger.error({ err: (err as Error).message }, "telegram update failed"));
  }
  return NextResponse.json({ ok: true });
}
