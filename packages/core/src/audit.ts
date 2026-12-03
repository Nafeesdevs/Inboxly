import { and, auditLog, channelLinks, db, eq, notifications } from "@inboxly/db";
import { logger } from "@inboxly/shared";

export async function audit(entry: {
  userId: string | null;
  actor: "user" | "system" | "worker";
  action: string;
  entityType: string;
  entityId?: string | null;
  data?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db().insert(auditLog).values({
      userId: entry.userId,
      actor: entry.actor,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      data: entry.data ?? null,
    });
  } catch (err) {
    // Audit failures must never break the user flow, but they must be visible.
    logger.error({ err, action: entry.action }, "audit write failed");
  }
}

/** "No silent failures": anything the user should know about becomes a notification. */
export async function notify(n: {
  userId: string;
  kind: "send_failed" | "reconnect_needed" | "follow_up" | "sent" | "info";
  title: string;
  body: string;
  link?: string;
}): Promise<void> {
  await db().insert(notifications).values({ userId: n.userId, kind: n.kind, title: n.title, body: n.body, link: n.link ?? null });

  // Also push to any linked Telegram chat (best effort; never blocks the caller).
  if (process.env.TELEGRAM_BOT_TOKEN && n.kind !== "sent") {
    const chats = await db()
      .select({ id: channelLinks.externalId })
      .from(channelLinks)
      .where(and(eq(channelLinks.userId, n.userId), eq(channelLinks.channel, "telegram")))
      .catch(() => []);
    if (chats.length) {
      const { sendTelegram } = await import("./channels/telegram");
      const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      await Promise.allSettled(chats.map((c) => sendTelegram(c.id, `<b>${esc(n.title)}</b>\n${esc(n.body)}`)));
    }
  }
}
