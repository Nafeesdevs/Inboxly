/**
 * Telegram end-to-end simulation: the real pipeline + real Postgres, with Telegram's
 * servers faked (no bot token needed). Run: pnpm tsx scripts/telegram-sim.ts
 */
process.env.LLM_PROVIDER ??= "mock";
process.env.TELEGRAM_BOT_TOKEN ??= "123:FAKE";
delete process.env.TELEGRAM_BOT_USERNAME;

import assert from "node:assert/strict";
import { createDemoAccount, createLinkCode, handleTelegramUpdate, telegramChatsFor, saveTemplate } from "@inboxly/core";
import { closeDb, db, drafts, eq } from "@inboxly/db";

type Sent = { method: string; body: Record<string, any> };
const sent: Sent[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  if (!url.startsWith("https://api.telegram.org/")) return realFetch(input, init);
  const method = url.split("/").pop()!;
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  sent.push({ method, body });
  const result = method === "getMe" ? { username: "inboxly_test_bot" } : method === "sendMessage" ? { message_id: sent.length } : true;
  return new Response(JSON.stringify({ ok: true, result }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const CHAT = 5_000_000 + Math.floor(Math.random() * 4_000_000); // fresh chat per run
const lastMessage = () => [...sent].reverse().find((s) => s.method === "sendMessage")!.body;
const buttons = (m: Record<string, any>) => (m.reply_markup?.inline_keyboard ?? []).flat() as { text: string; callback_data?: string; url?: string }[];
const say = (text: string) => handleTelegramUpdate({ update_id: 1, message: { chat: { id: CHAT }, text } });
const tap = (data: string) => handleTelegramUpdate({ update_id: 1, callback_query: { id: "cb", data, message: { chat: { id: CHAT } } } });

let step = 0;
async function check(name: string, fn: () => Promise<void>) {
  step++;
  await fn();
  console.log(`  ✓ ${step}. ${name}`);
}

async function main() {
  const user = await createDemoAccount();

  await check("Unlinked chat is told how to connect", async () => {
    await say("hello");
    assert.match(lastMessage().text, /Connect Telegram/);
  });

  await check("One-button connect: deep link t.me/<bot>?start=link_<code> links the chat", async () => {
    const link = await createLinkCode(user.id);
    assert.equal(link.url, `https://t.me/inboxly_test_bot?start=link_${link.code}`);
    await say(`/start link_${link.code}`);
    assert.match(lastMessage().text, /Connected to/);
    assert.deepEqual(await telegramChatsFor(user.id), [String(CHAT)]);
  });

  await check("No localhost link buttons (Telegram would reject the whole message)", async () => {
    assert.ok(!JSON.stringify(sent).includes("localhost"));
  });

  let draftId = "";
  await check("Tanglish command → verified draft with approve, tone and cancel buttons", async () => {
    await say("@justin ku naalaiku leave mail anuppu, fever");
    const m = lastMessage();
    assert.match(m.text, /Fact-Lock: \d+ verified/);
    const b = buttons(m);
    const send = b.find((x) => x.callback_data?.startsWith("send:"));
    assert.ok(send, "approve button");
    assert.ok(b.some((x) => x.callback_data?.endsWith(":formal")) && b.some((x) => x.callback_data?.startsWith("del:")));
    draftId = send!.callback_data!.split(":")[1]!;
    assert.ok(b.every((x) => (x.callback_data ?? "").length <= 64), "callback_data within Telegram's 64-byte limit");
  });

  await check("Formal and Shorter buttons rewrite the draft", async () => {
    await tap(`tone:${draftId}:formal`);
    assert.match(lastMessage().text, /Dear|Regards/);
    await tap(`tone:${draftId}:len`);
    const [d] = await db().select().from(drafts).where(eq(drafts.id, draftId));
    assert.equal(d!.length, "short");
    assert.ok(buttons(lastMessage()).some((x) => x.text === "Longer"));
  });

  await check("/drafts lists it and Show re-opens it", async () => {
    await say("/drafts");
    const show = buttons(lastMessage()).find((x) => x.callback_data === `show:${draftId}`);
    assert.ok(show);
    await tap(show!.callback_data!);
    assert.ok(buttons(lastMessage()).some((x) => x.callback_data === `send:${draftId}`));
  });

  await check("Ambiguous recipient asks with buttons, answer continues the draft", async () => {
    await say("priya ku thanks mail anupu");
    const opts = buttons(lastMessage()).filter((x) => x.callback_data?.startsWith("ans:"));
    assert.ok(opts.length >= 2, "two Priyas offered");
    await tap(opts[0]!.callback_data!);
    assert.match(lastMessage().text, /Fact-Lock/);
  });

  await check("/templates → Draft now creates a draft", async () => {
    await saveTemplate(user.id, { name: "Daily status", command: "Send my daily status report for {today} to justin", scheduleKind: "none", scheduleTime: null, scheduleWeekday: null, enabled: true });
    await say("/templates");
    const t = buttons(lastMessage()).find((x) => x.callback_data?.startsWith("tpl:"));
    assert.ok(t);
    await tap(t!.callback_data!);
    assert.match(lastMessage().text, /Fact-Lock|\?/);
  });

  await check("/inbox summary flags phishing and offers smart replies; Use 1 makes a reply draft", async () => {
    await say("/inbox tanglish");
    const m = lastMessage();
    assert.match(m.text, /suspicious/);
    const reply = buttons(m).find((x) => x.callback_data?.startsWith("sr:"));
    assert.ok(reply, "reply button for a needs-reply email");
    await tap(reply!.callback_data!);
    const use = buttons(lastMessage()).find((x) => x.callback_data?.startsWith("use:"));
    assert.ok(use);
    await tap(use!.callback_data!);
    assert.match(lastMessage().text, /Fact-Lock/);
  });

  await check("Approve sends with an Undo button; Cancel draft works", async () => {
    await tap(`send:${draftId}`);
    assert.ok(buttons(lastMessage()).some((x) => x.callback_data === `undo:${draftId}`));
    await tap(`undo:${draftId}`);
    assert.match(lastMessage().text, /Cancelled|Too late/);
    await tap(`del:${draftId}`);
    assert.match(lastMessage().text, /Draft cancelled/);
  });

  await check("No emoji in bot messages", async () => {
    const all = sent.filter((s) => s.method === "sendMessage").map((s) => JSON.stringify(s.body)).join("\n");
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all));
  });

  console.log(`${step} Telegram checks passed.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
    process.exit();
  });
