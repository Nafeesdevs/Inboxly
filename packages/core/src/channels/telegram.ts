import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, channelLinks, claims, commands, db, desc, drafts, eq, gt, inArray, linkCodes, users } from "@inboxly/db";
import { env, logger } from "@inboxly/shared";
import { createUpload } from "../files/uploads";
import { createReplyDraft, getInboxSummary, getSmartReplies } from "../inbox/service";
import { answerClarification, approveDraft, cancelDraft, processCommand, rewriteDraft, undoSend, UserFacingError, type PipelineResult } from "../pipeline/run";
import { listTemplates, runTemplate } from "../templates/service";

/**
 * TELEGRAM CHANNEL — the whole app, from your phone.
 *   Connect: Settings → "Connect Telegram" opens t.me/<bot>?start=link_<code>; tapping Start links the chat.
 *   Then: type any command (or send a file with a caption), answer questions with buttons,
 *   change tone, approve/undo/cancel, /inbox (summary + smart replies), /drafts, /templates.
 * Transport: webhook (public HTTPS app) or long polling from the worker (works on localhost).
 * Safety: only linked chats are accepted; the webhook checks a secret header; drafts with
 * firewall confirmations or blocks can't be approved from chat — they must be reviewed in the app.
 */

export interface TgUpdate {
  update_id?: number;
  message?: {
    chat: { id: number };
    text?: string;
    caption?: string;
    from?: { first_name?: string };
    document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
  };
  callback_query?: { id: string; data?: string; message?: { chat: { id: number } } };
}

type Button = { text: string; callback_data?: string; url?: string };

export function telegramConfigured(): boolean {
  return !!env().TELEGRAM_BOT_TOKEN;
}

/** "polling" on localhost; "webhook" once the app has a public HTTPS address (e.g. Render). */
export function telegramMode(): "webhook" | "polling" {
  const e = env();
  if (e.TELEGRAM_MODE === "webhook" || e.TELEGRAM_MODE === "polling") return e.TELEGRAM_MODE;
  return e.APP_URL.startsWith("https://") ? "webhook" : "polling";
}

/**
 * Secret Telegram echoes back on every webhook call. Uses TELEGRAM_WEBHOOK_SECRET when set,
 * otherwise derives one from SESSION_SECRET (hex only: Telegram allows A-Z, a-z, 0-9, _ and -).
 */
export function telegramWebhookSecret(): string {
  const e = env();
  if (e.TELEGRAM_WEBHOOK_SECRET) return e.TELEGRAM_WEBHOOK_SECRET;
  return createHash("sha256").update(`telegram-webhook:${e.SESSION_SECRET}`).digest("hex");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function tgCall<T = unknown>(method: string, body: Record<string, unknown>, timeoutMs = 15_000): Promise<T | null> {
  const token = env().TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
    if (!res.ok || !data?.ok) {
      logger.warn({ status: res.status, method, description: data?.description }, "telegram api error");
      return null;
    }
    return data.result ?? null;
  } catch (err) {
    logger.warn({ err: (err as Error).message, method }, "telegram call failed");
    return null;
  }
}

let cachedUsername: string | null | undefined;
/** Bot username from env, or asked from Telegram once (so only the token is required). */
export async function telegramBotUsername(): Promise<string | null> {
  if (env().TELEGRAM_BOT_USERNAME) return env().TELEGRAM_BOT_USERNAME!.replace(/^@/, "");
  if (cachedUsername !== undefined) return cachedUsername;
  const me = await tgCall<{ username?: string }>("getMe", {});
  cachedUsername = me?.username ?? null;
  return cachedUsername;
}

/** Telegram refuses link buttons to localhost/private addresses — only add them for public URLs. */
function publicAppUrl(): string | null {
  const url = env().APP_URL.replace(/\/$/, "");
  try {
    const host = new URL(url).hostname;
    if (host === "localhost" || host.endsWith(".localhost") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host === "[::1]") return null;
    return url;
  } catch {
    return null;
  }
}
const openButton = (path: string): Button[][] => {
  const base = publicAppUrl();
  return base ? [[{ text: "Open in Inboxly", url: `${base}${path}` }]] : [];
};

export async function sendTelegram(chatId: string | number, html: string, buttons: Button[][] = []): Promise<void> {
  await tgCall("sendMessage", {
    chat_id: chatId,
    text: html.slice(0, 4000),
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

/* ───────────────────────── linking ───────────────────────── */

export async function createLinkCode(userId: string): Promise<{ code: string; expiresAt: Date; botUsername: string | null; url: string | null }> {
  const code = String(randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 10 * 60_000);
  await db().delete(linkCodes).where(eq(linkCodes.userId, userId));
  await db().insert(linkCodes).values({ code, userId, channel: "telegram", expiresAt });
  const botUsername = await telegramBotUsername();
  return { code, expiresAt, botUsername, url: botUsername ? `https://t.me/${botUsername}?start=link_${code}` : null };
}

export async function unlinkTelegram(userId: string): Promise<void> {
  await db().delete(channelLinks).where(and(eq(channelLinks.userId, userId), eq(channelLinks.channel, "telegram")));
}

export async function telegramChatsFor(userId: string): Promise<string[]> {
  const rows = await db()
    .select({ id: channelLinks.externalId })
    .from(channelLinks)
    .where(and(eq(channelLinks.userId, userId), eq(channelLinks.channel, "telegram")));
  return rows.map((r) => r.id);
}

async function userForChat(chatId: string): Promise<string | null> {
  const [row] = await db()
    .select()
    .from(channelLinks)
    .where(and(eq(channelLinks.channel, "telegram"), eq(channelLinks.externalId, chatId)));
  return row?.userId ?? null;
}

async function linkChat(chatId: string, code: string): Promise<void> {
  const [row] = await db()
    .select()
    .from(linkCodes)
    .where(and(eq(linkCodes.code, code), gt(linkCodes.expiresAt, new Date())));
  if (!row) {
    await sendTelegram(chatId, "That link has expired. Open Inboxly → Settings and press <b>Connect Telegram</b> again.");
    return;
  }
  await db().delete(linkCodes).where(eq(linkCodes.code, row.code));
  await db()
    .insert(channelLinks)
    .values({ userId: row.userId, channel: "telegram", externalId: chatId })
    .onConflictDoUpdate({ target: [channelLinks.channel, channelLinks.externalId], set: { userId: row.userId } });
  const [u] = await db().select().from(users).where(eq(users.id, row.userId));
  await sendTelegram(chatId, `Connected to <b>${esc(u?.email ?? "your account")}</b>.\n\n${HELP}`);
}

/* ─────────────── short-lived button state (callback_data max 64 bytes) ─────────────── */

const pending = new Map<string, { at: number; data: unknown }>();
function remember(data: unknown): string {
  const key = randomBytes(6).toString("base64url");
  pending.set(key, { at: Date.now(), data });
  for (const [k, v] of pending) if (Date.now() - v.at > 30 * 60_000) pending.delete(k);
  return key;
}
function recall<T>(key: string): T | null {
  return (pending.get(key)?.data as T | undefined) ?? null;
}

/* ───────────────────────── rendering ───────────────────────── */

const HELP = [
  "<b>What you can do here</b>",
  "Type what to send, in any language, e.g. <i>@justin ku naalaiku leave mail anupu, fever</i>",
  "Send a file with a caption like <i>send the first 10 lines to priya</i>",
  "/inbox  summary of new email, with smart replies",
  "/drafts  drafts waiting for you",
  "/templates  your templates, draft one now",
  "/help  this list",
].join("\n");

const BOT_COMMANDS = [
  { command: "inbox", description: "Summary of new email, with smart replies" },
  { command: "drafts", description: "Drafts waiting for you" },
  { command: "templates", description: "Your templates" },
  { command: "help", description: "What the bot can do" },
];

/** The verified draft as a chat message, with the actions that are safe from chat. */
async function replyWithDraft(chatId: string, result: PipelineResult | { draftId: string }): Promise<void> {
  const [d] = await db().select().from(drafts).where(eq(drafts.id, result.draftId));
  if (!d) return;

  if ("state" in result && result.state === "NEEDS_CLARIFICATION") {
    const q = result.questions[0]!;
    const buttons = q.options.slice(0, 4).map((o, i) => [{ text: o.slice(0, 60), callback_data: `ans:${d.id}:${i}` }]);
    await sendTelegram(chatId, `<b>${esc(q.question)}</b>${q.options.length ? "" : "\n\nPlease answer this one in the app."}`, [...buttons, ...openButton(`/app/drafts/${d.id}`)]);
    return;
  }

  const cs = await db().select().from(claims).where(eq(claims.draftId, d.id));
  const flagged = cs.filter((c) => !c.verified && c.userDecision !== "approved");
  const blocks = d.firewall?.findings.filter((f) => f.severity === "block") ?? [];
  const confirms = d.firewall?.findings.filter((f) => f.severity === "confirm") ?? [];
  const to = d.to.map((r) => `${esc(r.name)} &lt;${esc(r.email)}&gt;`).join(", ");

  const lines = [
    `<b>${esc(d.subject)}</b>`,
    `To: ${to || "(no recipient yet)"}`,
    "",
    esc(d.bodyText),
    "",
    `Fact-Lock: ${cs.length - flagged.length} verified${flagged.length ? `, <b>${flagged.length} flagged</b>` : ""}`,
    `Firewall: ${blocks.length ? `<b>blocked</b>, ${esc(blocks[0]!.message)}` : confirms.length ? `${confirms.length} item(s) to confirm in the app` : "all checks passed"}`,
  ];
  const canSendFromChat = d.state === "READY_FOR_REVIEW" && d.firewall?.passed && confirms.length === 0 && flagged.length === 0;
  const buttons: Button[][] = [];
  if (canSendFromChat) buttons.push([{ text: "Approve and send", callback_data: `send:${d.id}` }]);
  if (d.state === "READY_FOR_REVIEW") {
    buttons.push([
      { text: "Formal", callback_data: `tone:${d.id}:formal` },
      { text: "Friendly", callback_data: `tone:${d.id}:friendly` },
      { text: d.length === "short" ? "Longer" : "Shorter", callback_data: `tone:${d.id}:len` },
    ]);
    buttons.push([{ text: "Cancel draft", callback_data: `del:${d.id}` }]);
  }
  buttons.push(...openButton(`/app/drafts/${d.id}`));
  if (!canSendFromChat && d.state === "READY_FOR_REVIEW") lines.push("", "Review the flagged items in the app before sending.");
  await sendTelegram(chatId, lines.join("\n"), buttons);
}

const LANG_ALIASES: Record<string, string> = { tanglish: "ta-Latn", tamil: "ta", hinglish: "hi-Latn", hindi: "hi", english: "en", spanish: "es" };

async function sendInbox(chatId: string, userId: string, arg: string | undefined): Promise<void> {
  const [u] = await db().select().from(users).where(eq(users.id, userId));
  const language = (arg && (LANG_ALIASES[arg.toLowerCase()] ?? arg)) || u?.defaultOutputLanguage || "en";
  await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
  const s = await getInboxSummary(userId, { language });
  if (s.status === "no_mailbox") return sendTelegram(chatId, "Connect Gmail or Outlook in Inboxly → Settings first.");
  if (s.status === "needs_permission") return sendTelegram(chatId, `Inbox reading is off for ${esc(s.address)}. Turn it on in Inboxly → Settings → Connect Gmail (allow inbox reading).`);
  const top = s.items.slice(0, 8);
  const lines = [`<b>Last 24 hours</b>`, esc(s.overview), ""];
  const buttons: Button[][] = [];
  top.forEach((m, i) => {
    const tag = m.category === "suspicious" ? " <b>(suspicious)</b>" : m.needsReply ? " (needs reply)" : "";
    lines.push(`${i + 1}. <b>${esc(m.from.name)}</b>: ${esc(m.subject)}${tag}\n${esc(m.summary)}`);
    if (m.category !== "suspicious" && m.needsReply) buttons.push([{ text: `Reply to ${i + 1}. ${m.from.name}`.slice(0, 60), callback_data: `sr:${remember({ messageId: m.id })}` }]);
  });
  if (!top.length) lines.push("Nothing new.");
  await sendTelegram(chatId, lines.join("\n"), buttons);
}

async function sendDrafts(chatId: string, userId: string): Promise<void> {
  const rows = await db()
    .select({ id: drafts.id, subject: drafts.subject, state: drafts.state })
    .from(drafts)
    .where(and(eq(drafts.userId, userId), inArray(drafts.state, ["READY_FOR_REVIEW", "NEEDS_CLARIFICATION"])))
    .orderBy(desc(drafts.updatedAt))
    .limit(6);
  if (!rows.length) return sendTelegram(chatId, "No drafts waiting for you.");
  await sendTelegram(
    chatId,
    "<b>Waiting for you</b>",
    rows.map((r) => [{ text: `${r.state === "NEEDS_CLARIFICATION" ? "Question: " : ""}${r.subject || "Untitled draft"}`.slice(0, 60), callback_data: `show:${r.id}` }]),
  );
}

async function sendTemplates(chatId: string, userId: string): Promise<void> {
  const list = await listTemplates(userId);
  if (!list.length) return sendTelegram(chatId, "No templates yet. Create one in Inboxly → Templates.");
  await sendTelegram(
    chatId,
    "<b>Your templates</b>\nTap one to draft it now.",
    list.slice(0, 8).map((t) => [{ text: t.name.slice(0, 60), callback_data: `tpl:${t.id}` }]),
  );
}

/* ───────────────────────── updates ───────────────────────── */

async function downloadDocument(fileId: string): Promise<Buffer | null> {
  const file = await tgCall<{ file_path?: string }>("getFile", { file_id: fileId });
  if (!file?.file_path) return null;
  const res = await fetch(`https://api.telegram.org/file/bot${env().TELEGRAM_BOT_TOKEN}/${file.file_path}`, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

export async function handleTelegramUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) return handleCallback(update.callback_query);
  const msg = update.message;
  if (!msg) return;
  const chatId = String(msg.chat.id);
  const text = (msg.text ?? msg.caption ?? "").trim();

  const start = text.match(/^\/start(?:\s+link_(\d{6}))?$/);
  if (start) {
    if (start[1]) return linkChat(chatId, start[1]);
    const linked = await userForChat(chatId);
    return sendTelegram(chatId, linked ? HELP : "Hi. To use this bot, open Inboxly → Settings and press <b>Connect Telegram</b>.");
  }
  const legacy = text.match(/^\/link\s+(\d{6})$/);
  if (legacy) return linkChat(chatId, legacy[1]!);

  const userId = await userForChat(chatId);
  if (!userId) {
    await sendTelegram(chatId, "This chat isn't connected yet. Open Inboxly → Settings and press <b>Connect Telegram</b>.");
    return;
  }

  try {
    const [cmd, arg] = text.split(/\s+/, 2);
    if (cmd === "/help") return await sendTelegram(chatId, HELP);
    if (cmd === "/inbox") return await sendInbox(chatId, userId, arg);
    if (cmd === "/drafts") return await sendDrafts(chatId, userId);
    if (cmd === "/templates") return await sendTemplates(chatId, userId);
    if (cmd === "/unlink") {
      await unlinkTelegram(userId);
      return await sendTelegram(chatId, "Disconnected. Connect again any time from Inboxly → Settings.");
    }

    let uploadIds: string[] | undefined;
    if (msg.document) {
      if ((msg.document.file_size ?? 0) > 20 * 1024 * 1024) return await sendTelegram(chatId, "That file is over 20 MB, which is Telegram's limit for bots.");
      if (!text) return await sendTelegram(chatId, "Add a caption saying what to send, e.g. <i>send the first 10 lines to priya</i>.");
      const data = await downloadDocument(msg.document.file_id);
      if (!data) return await sendTelegram(chatId, "Couldn't download that file from Telegram. Please try again.");
      const up = await createUpload(userId, { filename: msg.document.file_name ?? "file", mimeType: msg.document.mime_type ?? "application/octet-stream", data });
      uploadIds = [up.id];
    }
    if (!text) return;

    await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
    const result = await processCommand({ userId, text, uploadIds });
    await replyWithDraft(chatId, result);
  } catch (err) {
    const message = err instanceof UserFacingError || (err as Error)?.name === "LlmUnavailableError" ? (err as Error).message : "Something went wrong. It's been logged.";
    await sendTelegram(chatId, esc(message));
    if (message.startsWith("Something")) logger.error({ err: (err as Error).message }, "telegram command failed");
  }
}

async function handleCallback(cb: NonNullable<TgUpdate["callback_query"]>): Promise<void> {
  const chatId = String(cb.message?.chat.id ?? "");
  await tgCall("answerCallbackQuery", { callback_query_id: cb.id });
  const userId = chatId ? await userForChat(chatId) : null;
  if (!userId || !cb.data) return;
  const [action, id, arg] = cb.data.split(":");
  if (!id) return;

  try {
    if (action === "send") {
      const res = await approveDraft({ userId, draftId: id, acknowledgedRules: [] });
      const secs = Math.max(1, Math.round((res.undoUntil.getTime() - Date.now()) / 1000));
      await sendTelegram(chatId, secs > 60 ? `Scheduled for ${esc(res.sendAt.toISOString())}` : `Sending in ${secs}s.`, [[{ text: "Undo", callback_data: `undo:${id}` }]]);
    } else if (action === "undo") {
      const { undone } = await undoSend({ userId, draftId: id });
      await sendTelegram(chatId, undone ? "Cancelled. The draft is back in review." : "Too late, it has already been sent.");
    } else if (action === "ans") {
      const [d] = await db().select().from(drafts).where(and(eq(drafts.id, id), eq(drafts.userId, userId)));
      const [cmd] = d?.commandId ? await db().select().from(commands).where(eq(commands.id, d.commandId)) : [];
      const q = cmd?.clarification?.questions?.[0];
      const option = q?.options[Number(arg)];
      if (!q || !option) return;
      await replyWithDraft(chatId, await answerClarification({ userId, draftId: id, answers: { [q.field]: option } }));
    } else if (action === "tone") {
      const [d] = await db().select().from(drafts).where(and(eq(drafts.id, id), eq(drafts.userId, userId)));
      if (!d) return;
      await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
      const current = d.tone === "formal" || d.tone === "friendly" ? d.tone : "neutral";
      const tone = arg === "len" ? current : (arg as "formal" | "friendly");
      const length = arg === "len" ? (d.length === "short" ? "normal" : "short") : d.length;
      await rewriteDraft({ userId, draftId: id, tone, length });
      await replyWithDraft(chatId, { draftId: id });
    } else if (action === "del") {
      await cancelDraft({ userId, draftId: id });
      await sendTelegram(chatId, "Draft cancelled.");
    } else if (action === "show") {
      const [d] = await db().select().from(drafts).where(and(eq(drafts.id, id), eq(drafts.userId, userId)));
      if (!d) return;
      if (d.state === "NEEDS_CLARIFICATION") {
        const [cmd] = d.commandId ? await db().select().from(commands).where(eq(commands.id, d.commandId)) : [];
        await replyWithDraft(chatId, { draftId: id, state: "NEEDS_CLARIFICATION", questions: cmd?.clarification?.questions ?? [] } as unknown as PipelineResult);
      } else await replyWithDraft(chatId, { draftId: id });
    } else if (action === "tpl") {
      await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
      await replyWithDraft(chatId, await runTemplate(userId, id));
    } else if (action === "sr") {
      const ref = recall<{ messageId: string }>(id);
      if (!ref) return await sendTelegram(chatId, "That button has expired. Send /inbox again.");
      await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
      const { message, replies } = await getSmartReplies(userId, ref.messageId, { language: "en", tone: "neutral" });
      const key = remember({ messageId: message.id, bodies: replies.map((r) => r.body) });
      const text = [`<b>Reply to ${esc(message.from.name)}</b>: ${esc(message.subject)}`, ""]
        .concat(replies.map((r, i) => `<b>${i + 1}. ${esc(r.label)}</b>\n${esc(r.body)}`))
        .join("\n\n");
      await sendTelegram(chatId, text, [replies.map((_, i) => ({ text: `Use ${i + 1}`, callback_data: `use:${key}:${i}` }))]);
    } else if (action === "use") {
      const ref = recall<{ messageId: string; bodies: string[] }>(id);
      const body = ref?.bodies[Number(arg)];
      if (!ref || !body) return await sendTelegram(chatId, "That button has expired. Send /inbox again.");
      const draftId = await createReplyDraft(userId, { messageId: ref.messageId, body, tone: "neutral" });
      await replyWithDraft(chatId, { draftId });
    }
  } catch (err) {
    const message = err instanceof UserFacingError || (err as Error)?.name === "LlmUnavailableError" ? (err as Error).message : "Something went wrong.";
    await sendTelegram(chatId, esc(message), action && ["send", "tone", "del", "show"].includes(action) ? openButton(`/app/drafts/${id}`) : []);
    if (message === "Something went wrong.") logger.error({ err: (err as Error).message, action }, "telegram callback failed");
  }
}

/* ───────────────────────── webhook (public HTTPS app) ───────────────────────── */

/**
 * Points Telegram at {APP_URL}/api/channels/telegram/webhook. Called by the worker at start-up.
 * On a free host that sleeps, an incoming Telegram message also wakes the app.
 */
export async function registerTelegramWebhook(): Promise<boolean> {
  if (!telegramConfigured()) return false;
  const url = `${env().APP_URL.replace(/\/$/, "")}/api/channels/telegram/webhook`;
  const ok = await tgCall<boolean>("setWebhook", {
    url,
    secret_token: telegramWebhookSecret(),
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
  });
  await tgCall("setMyCommands", { commands: BOT_COMMANDS });
  if (ok) logger.info({ url }, "telegram: webhook registered");
  else logger.warn({ url }, "telegram: could not register webhook");
  return !!ok;
}

/* ───────────────────────── long polling (local / no public URL) ───────────────────────── */

/**
 * Receives updates by asking Telegram (getUpdates) instead of a webhook, so the bot works
 * on localhost. Runs in the worker. Stops when `shouldStop()` returns true.
 */
export async function runTelegramPolling(shouldStop: () => boolean): Promise<void> {
  if (!telegramConfigured()) return;
  await tgCall("deleteWebhook", { drop_pending_updates: false });
  await tgCall("setMyCommands", { commands: BOT_COMMANDS });
  const name = await telegramBotUsername();
  logger.info({ bot: name }, "telegram: polling for messages");
  let offset = 0;
  while (!shouldStop()) {
    const updates = await tgCall<(TgUpdate & { update_id: number })[]>(
      "getUpdates",
      { offset, timeout: 25, allowed_updates: ["message", "callback_query"] },
      35_000,
    );
    if (!updates) {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    for (const u of updates) {
      offset = u.update_id + 1;
      await handleTelegramUpdate(u).catch((err) => logger.error({ err: (err as Error).message }, "telegram update failed"));
    }
  }
}
