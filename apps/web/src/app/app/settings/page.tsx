import { telegramBotUsername, telegramChatsFor, telegramConfigured } from "@inboxly/core";
import { db, eq, mailboxAccounts } from "@inboxly/db";
import { isProviderConfigured } from "@inboxly/providers";
import { SettingsPanel } from "@/components/settings-panel";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Settings" };

const MESSAGES: Record<string, { tone: "ok" | "err"; text: string }> = {
  connected: { tone: "ok", text: "Mailbox connected. Contacts are being imported." },
  welcome: { tone: "ok", text: "Welcome! Connect the mailbox you want Inboxly to send from." },
  access_denied: { tone: "err", text: "You cancelled the connection." },
  invalid_state: { tone: "err", text: "That connection link expired. Please try again." },
  connect_failed: { tone: "err", text: "Couldn't connect the mailbox. Please try again." },
  google_not_configured: { tone: "err", text: "Google isn't configured on this server (GOOGLE_CLIENT_ID / SECRET)." },
  microsoft_not_configured: { tone: "err", text: "Microsoft isn't configured on this server (MICROSOFT_CLIENT_ID / SECRET)." },
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const key = sp.error ?? (sp.connected ? "connected" : sp.welcome ? "welcome" : undefined);
  const mailboxes = await db().select().from(mailboxAccounts).where(eq(mailboxAccounts.userId, user.id));
  const telegramChats = await telegramChatsFor(user.id);

  return (
    <div>
      <PageHeader title="Settings" subtitle="Your profile, mailboxes and data." />
      <SettingsPanel
        message={key ? MESSAGES[key] ?? null : null}
        user={{ email: user.email, name: user.name ?? "", signature: user.signature ?? "", timezone: user.timezone, defaultOutputLanguage: user.defaultOutputLanguage }}
        mailboxes={mailboxes.map((m) => ({
          id: m.id,
          provider: m.provider,
          address: m.address,
          status: m.status,
          canReadInbox: m.scopes.some((s) => /gmail\.readonly|Mail\.Read$/i.test(s)),
        }))}
        providers={{ google: isProviderConfigured("google"), microsoft: isProviderConfigured("microsoft") }}
        telegram={{ configured: telegramConfigured(), linked: telegramChats.length > 0, botUsername: telegramConfigured() ? await telegramBotUsername() : null }}
      />
    </div>
  );
}
