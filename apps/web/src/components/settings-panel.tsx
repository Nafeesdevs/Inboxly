"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FlaskConical, Mail, MessageCircle, PlugZap, RefreshCw, ShieldAlert, Trash2, UserRound } from "@/components/icons";
import { api, ApiError } from "@/lib/client";
import { Badge, Button, buttonStyles, Card, CardHeader, cn, Field, Input, Textarea } from "./ui";

interface Props {
  message: { tone: "ok" | "err"; text: string } | null;
  user: { email: string; name: string; signature: string; timezone: string; defaultOutputLanguage: string };
  mailboxes: { id: string; provider: string; address: string; status: string; canReadInbox: boolean }[];
  providers: { google: boolean; microsoft: boolean };
  telegram: { configured: boolean; linked: boolean; botUsername: string | null };
}

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"];
const OUTPUT_LANGS = [
  ["en", "English"],
  ["ta", "Tamil"],
  ["hi", "Hindi"],
  ["ml", "Malayalam"],
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
];

export function SettingsPanel({ message, user, mailboxes, providers, telegram }: Props) {
  const router = useRouter();
  const [profile, setProfile] = useState(user);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [inboxRead, setInboxRead] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [tgLink, setTgLink] = useState<{ code: string; botUsername: string | null; url: string } | null>(null);
  const [tgLinked, setTgLinked] = useState(telegram.linked);
  const [receipt, setReceipt] = useState<{ id: string; deletedAt: string; counts: Record<string, number> } | null>(null);

  const saveProfile = async () => {
    setSaving(true);
    setError(null);
    try {
      await api("/api/settings", {
        method: "PATCH",
        body: { name: profile.name, signature: profile.signature || null, timezone: profile.timezone, defaultOutputLanguage: profile.defaultOutputLanguage },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const mailboxAction = async (id: string, action: "sync" | "disconnect") => {
    if (action === "disconnect" && !confirm("Disconnect this mailbox? Inboxly revokes its access and cancels queued sends from it.")) return;
    setBusy(`${action}:${id}`);
    setError(null);
    try {
      if (action === "sync") await api(`/api/mailboxes/${id}/sync`, { body: {} });
      else await api(`/api/mailboxes/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  // One-button connect: open Telegram at the bot with a one-time link, then watch for the link to complete.
  const connectTelegram = async () => {
    setBusy("tg:connect");
    setError(null);
    const tab = window.open("", "_blank"); // opened during the click so popup blockers allow it
    try {
      const link = await api<{ code: string; botUsername: string | null; url: string }>("/api/channels/telegram/link", { body: {} });
      setTgLink(link);
      if (tab) tab.location.href = link.url;
    } catch (e) {
      tab?.close();
      setError(e instanceof ApiError ? e.message : "Couldn't start the Telegram connection");
    } finally {
      setBusy(null);
    }
  };

  const disconnectTelegram = async () => {
    setBusy("tg:unlink");
    setError(null);
    try {
      await api("/api/channels/telegram/link", { method: "DELETE" });
      setTgLinked(false);
      setTgLink(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (!tgLink || tgLinked) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > 10 * 60_000) return clearInterval(timer);
      const status = await api<{ linked: boolean }>("/api/channels/telegram/link").catch(() => null);
      if (status?.linked) {
        clearInterval(timer);
        setTgLinked(true);
        setTgLink(null);
        router.refresh();
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [tgLink, tgLinked, router]);

  const deleteEverything = async () => {
    setBusy("delete");
    setError(null);
    try {
      setReceipt(await api("/api/account", { method: "DELETE", body: { confirmEmail } }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete");
    } finally {
      setBusy(null);
    }
  };

  if (receipt) {
    return (
      <Card className="mx-auto max-w-xl p-8">
        <CheckCircle2 className="size-8 text-emerald-600" />
        <h2 className="mt-4 text-xl font-semibold text-ink-950">Everything is deleted</h2>
        <p className="mt-1 text-sm text-ink-500">Keep this receipt. It records exactly what was erased.</p>
        <dl className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-ink-50 p-4 font-mono text-xs">
          <dt className="text-ink-500">Receipt</dt>
          <dd className="truncate">{receipt.id}</dd>
          <dt className="text-ink-500">Deleted at</dt>
          <dd>{new Date(receipt.deletedAt).toLocaleString()}</dd>
          {Object.entries(receipt.counts).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-500">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <a href="/" className={buttonStyles({ className: "mt-6" })}>
          Back to home
        </a>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl p-3 text-sm ring-1",
            message.tone === "ok" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-rose-200",
          )}
        >
          {message.tone === "ok" ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />} {message.text}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
          <AlertTriangle className="size-4" /> {error}
        </div>
      )}

      <Card>
        <CardHeader title="Mailboxes" subtitle="Where Inboxly sends from. Send-only access by default." icon={<Mail className="size-4" />} />
        <ul className="divide-y divide-ink-100">
          {mailboxes.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                <p className="flex items-center gap-2 font-medium break-all text-ink-900">
                  {m.provider === "demo" && <FlaskConical className="size-4 text-brand-500" />} {m.address}
                </p>
                <p className="text-xs text-ink-500">
                  {m.provider === "google" ? "Gmail" : m.provider === "microsoft" ? "Outlook" : "Demo sandbox"}, {m.canReadInbox ? "send + read replies" : "send only"}
                </p>
              </div>
              <Badge tone={m.status === "connected" ? "green" : m.status === "needs_reconnect" ? "red" : "gray"}>{m.status.replace("_", " ")}</Badge>
              {m.status !== "revoked" && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => mailboxAction(m.id, "sync")} loading={busy === `sync:${m.id}`}>
                    <RefreshCw className="size-3.5" /> Sync contacts
                  </Button>
                  <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => mailboxAction(m.id, "disconnect")} loading={busy === `disconnect:${m.id}`}>
                    Disconnect
                  </Button>
                </>
              )}
              {m.status === "needs_reconnect" && m.provider !== "demo" && (
                <a href={`/api/mailboxes/connect/${m.provider}`} className={buttonStyles({ size: "sm" })}>
                  <PlugZap className="size-3.5" /> Reconnect
                </a>
              )}
            </li>
          ))}
        </ul>
        <div className="space-y-3 border-t border-ink-100 p-5">
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/mailboxes/connect/google${inboxRead ? "?inboxRead=1" : ""}`}
              className={buttonStyles({ variant: "secondary", className: cn(!providers.google && "pointer-events-none opacity-50") })}
            >
              Connect Gmail
            </a>
            <a
              href={`/api/mailboxes/connect/microsoft${inboxRead ? "?inboxRead=1" : ""}`}
              className={buttonStyles({ variant: "secondary", className: cn(!providers.microsoft && "pointer-events-none opacity-50") })}
            >
              Connect Outlook
            </a>
          </div>
          <label className="flex items-start gap-2 text-sm text-ink-700">
            <input type="checkbox" checked={inboxRead} onChange={(e) => setInboxRead(e.target.checked)} className="mt-1 accent-ink-900" />
            <span>
              Also allow inbox reading, for inbox summaries, smart replies and follow-up reminders.
              <span className="block text-xs text-ink-500">
                Google calls this a “restricted” permission. It works for up to 100 test users; a public launch needs Google’s verification and security assessment.
              </span>
            </span>
          </label>
          {!providers.google && !providers.microsoft && <p className="text-xs text-ink-500">Sign-in keys aren't set on this server yet. See “Google & Microsoft setup” in the README.</p>}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Telegram"
          subtitle="Write, approve and undo emails, check your inbox and run templates from Telegram. Alerts arrive there too."
          icon={<MessageCircle className="size-4" />}
          action={tgLinked ? <Badge tone="green">Connected</Badge> : undefined}
        />
        <div className="space-y-3 p-5 text-sm">
          {!telegram.configured ? (
            <div className="space-y-2 text-ink-600">
              <p>Telegram isn't set up on this server yet. It takes two minutes and is free:</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>
                  In Telegram, open <b className="text-ink-900">@BotFather</b>, send <code className="rounded-[4px] bg-ink-100 px-1">/newbot</code> and follow the steps.
                </li>
                <li>
                  Put the token it gives you in <code className="rounded-[4px] bg-ink-100 px-1">.env</code> as <code className="rounded-[4px] bg-ink-100 px-1">TELEGRAM_BOT_TOKEN</code>.
                </li>
                <li>Restart Inboxly. On your own computer nothing else is needed.</li>
              </ol>
            </div>
          ) : tgLinked ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-ink-700">
                Connected{telegram.botUsername ? (
                  <>
                    {" "}to{" "}
                    <a className="font-medium text-brand-700 underline decoration-brand-200 underline-offset-4" href={`https://t.me/${telegram.botUsername}`} target="_blank" rel="noreferrer">
                      @{telegram.botUsername}
                    </a>
                  </>
                ) : null}
                . Message the bot in any language, or send /help.
              </p>
              <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => void disconnectTelegram()} loading={busy === "tg:unlink"}>
                Disconnect
              </Button>
            </div>
          ) : tgLink ? (
            <div className="rounded-[12px] bg-paper p-4 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)]" role="status" aria-live="polite">
              <p className="font-medium text-ink-900">Tap Start in the Telegram chat that just opened.</p>
              <p className="mt-1 text-ink-600">This page updates by itself once you're connected.</p>
              <p className="mt-3 text-xs leading-relaxed text-ink-500">
                Didn't open?{" "}
                <a className="font-medium text-brand-700 underline" href={tgLink.url} target="_blank" rel="noreferrer">
                  Open the bot
                </a>{" "}
                or send it <code className="rounded-[4px] bg-ink-100 px-1">/link {tgLink.code}</code>. The link works for 10 minutes.
              </p>
            </div>
          ) : (
            <Button onClick={() => void connectTelegram()} loading={busy === "tg:connect"}>
              {busy !== "tg:connect" && <MessageCircle className="size-4" />} Connect Telegram
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Profile & writing" icon={<UserRound className="size-4" />} />
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="Your name">
            <Input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
          </Field>
          <Field label="Timezone" hint="“naalaiku 9 mani” is scheduled in this timezone.">
            <select
              value={profile.timezone}
              onChange={(e) => setProfile({ ...profile, timezone: e.target.value })}
              className="h-10 w-full well rounded-[10px] px-3 text-sm"
            >
              {[...new Set([profile.timezone, ...TIMEZONES])].map((tz) => (
                <option key={tz}>{tz}</option>
              ))}
            </select>
          </Field>
          <Field label="Default email language" hint="Commands can be in any language. This is the language emails are written in.">
            <select
              value={profile.defaultOutputLanguage}
              onChange={(e) => setProfile({ ...profile, defaultOutputLanguage: e.target.value })}
              className="h-10 w-full well rounded-[10px] px-3 text-sm"
            >
              {OUTPUT_LANGS.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Signature">
            <Textarea rows={3} value={profile.signature} onChange={(e) => setProfile({ ...profile, signature: e.target.value })} placeholder={"jhon\nSoftware Engineer"} />
          </Field>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-ink-100 px-5 py-3">
          {saved && <span className="text-sm text-emerald-600">Saved</span>}
          <Button onClick={saveProfile} loading={saving}>
            Save
          </Button>
        </div>
      </Card>

      <Card className="border-rose-200">
        <CardHeader
          title="Delete everything"
          subtitle="Revokes every mailbox token, cancels queued emails, deletes all files and data, and gives you a receipt."
          icon={<ShieldAlert className="size-4" />}
        />
        <div className="flex flex-wrap items-end gap-3 p-5">
          <Field label={`Type ${user.email} to confirm`}>
            <Input value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} className="w-80" />
          </Field>
          <Button variant="danger" disabled={confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()} loading={busy === "delete"} onClick={deleteEverything}>
            <Trash2 className="size-4" /> Delete my account & data
          </Button>
        </div>
      </Card>
    </div>
  );
}
