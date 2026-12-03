import Link from "next/link";
import { LegalPage, LegalTable } from "@/components/site/legal";

export const metadata = { title: "Privacy policy", description: "What Inboxly AI collects, why, where it goes, and how to delete it." };

const code = (s: string) => <code className="rounded-[4px] bg-ink-100 px-1 py-0.5 text-[13px] text-ink-800">{s}</code>;

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="25 November 2026"
      intro="Inboxly asks for the least access it needs, never sends without your approval, doesn't use your email to train AI models, and lets you delete everything with one button. This page explains exactly what that means."
      sections={[
        {
          id: "who",
          h: "Who this policy covers",
          body: (
            <>
              <p>
                Inboxly AI is open-source software that helps you write and send email from your own Gmail or Outlook account. It can be run by anyone: on your own computer, by
                your company, or as a hosted service. The person or organisation running the copy you use (the <b>operator</b>) controls your data and is responsible for it.
              </p>
              <p>This policy describes what the software collects and does. If you run Inboxly yourself, you are the operator.</p>
            </>
          ),
        },
        {
          id: "collect",
          h: "What Inboxly collects",
          body: (
            <>
              <ul>
                <li>
                  <b>Your account:</b> name, email address, the Google or Microsoft account ID you sign in with, time zone, preferred email language and signature.
                </li>
                <li>
                  <b>Mailbox connections:</b> the address of each connected mailbox, the permissions you granted, and access tokens, which are stored encrypted.
                </li>
                <li>
                  <b>What you write and send:</b> your commands, drafts, the facts Fact-Lock checked, firewall results, and a record of sent email (recipients, subject, body and time).
                </li>
                <li>
                  <b>Contacts:</b> contacts you add, and contacts imported from your Google or Microsoft address book when you connect a mailbox.
                </li>
                <li>
                  <b>Templates and style:</b> saved templates and schedules, the edits you make to drafts, and the style rules you choose to keep.
                </li>
                <li>
                  <b>Files you upload:</b> the file and its extracted text, kept so the part you asked for can be attached. Files are deleted automatically after 24 hours.
                </li>
                <li>
                  <b>Your inbox, only if you allow it:</b> new emails are fetched when you open the inbox summary, summarised, and kept in memory for a few minutes. They are not
                  saved to the database. The one exception is an email you reply to with a smart reply: it is saved with that draft so Fact-Lock can check the reply against it.
                </li>
                <li>
                  <b>Telegram, only if you connect it:</b> your Telegram chat ID, the messages and files you send to the bot, and the drafts it creates.
                </li>
                <li>
                  <b>Contact form:</b> your name, email, topic and message, plus a one-way hash of your IP address used only to limit spam.
                </li>
                <li>
                  <b>Activity and security:</b> an activity log of actions taken in your account (shown to you on the Status page), notifications, and server logs.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "permissions",
          h: "Mailbox permissions and why they're needed",
          body: (
            <>
              <p>Signing in only identifies you. Connecting a mailbox asks for the permissions below. Inbox reading is optional and asked for separately.</p>
              <LegalTable
                head={["Permission", "Why Inboxly needs it"]}
                rows={[
                  [<>Google: {code("gmail.send")}</>, "Send the emails you approve, from your own address."],
                  [<>Google: {code("contacts.readonly")}, {code("contacts.other.readonly")}</>, "Find the right person when you write “@Justin” or “my manager”."],
                  [<>Google: {code("gmail.readonly")} (optional)</>, "Inbox summaries and smart replies. Only requested if you turn them on."],
                  [<>Microsoft: {code("Mail.Send")}, {code("Mail.ReadWrite")}</>, "Send approved emails. Outlook needs write access to create a reply in the right conversation before sending it."],
                  [<>Microsoft: {code("Contacts.Read")}, {code("People.Read")}</>, "Find the right recipient from your contacts."],
                  [<>Microsoft: {code("Mail.Read")} (optional)</>, "Inbox summaries and smart replies, if you turn them on."],
                  [<>Both: sign-in and {code("offline_access")}</>, "Know who you are, and keep scheduled drafts working without signing in again."],
                ]}
              />
            </>
          ),
        },
        {
          id: "use",
          h: "How your information is used",
          body: (
            <ul>
              <li>To understand your commands, write drafts, check facts, and send the emails you approve, at the time you choose.</li>
              <li>To prepare scheduled drafts from your templates and notify you, in the app and on Telegram if connected.</li>
              <li>To summarise your inbox and suggest replies, if you've allowed inbox reading.</li>
              <li>To remember writing preferences you've agreed to. You can see and switch off every rule on the Insights page.</li>
              <li>To keep the service safe: daily sending limits, spam limits on the contact form, and detecting misuse.</li>
            </ul>
          ),
        },
        {
          id: "ai",
          h: "AI processing",
          body: (
            <>
              <p>
                To write and check drafts, Inboxly sends the relevant text to the AI service the operator has configured: your command, the names of the recipients, the part of
                a file you asked for, the email you're replying to, or the emails being summarised. Depending on configuration, this is one of:
              </p>
              <ul>
                <li>
                  <b>The built-in offline writer.</b> Nothing leaves the server.
                </li>
                <li>
                  <b>Groq</b>, <b>Google Gemini</b> or <b>Anthropic Claude</b>, under that company's API terms and privacy policy.
                </li>
              </ul>
              <p>
                Inboxly does not use your data to train any AI model. Some providers' <b>free tiers</b> allow the provider to use submitted content to improve their products (Google
                states this for the Gemini API free tier). Operators who handle other people's email should use a paid tier or the offline writer.
              </p>
              <p>Emails and files are read by an AI step that has no ability to send, delete or change anything, so instructions hidden inside them can't take actions.</p>
            </>
          ),
        },
        {
          id: "google",
          h: "Google user data",
          body: (
            <p>
              Inboxly's use and transfer of information received from Google APIs adheres to the{" "}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements. Google user data is used only to provide the features described here. It is not sold, not used for advertising, not
              used to train general AI models, and not read by people except with your permission, for security, or where the law requires it.
            </p>
          ),
        },
        {
          id: "sharing",
          h: "Who your information is shared with",
          body: (
            <>
              <ul>
                <li>
                  <b>Google or Microsoft,</b> to send your approved emails and read your contacts or inbox as permitted.
                </li>
                <li>
                  <b>The configured AI provider,</b> as described in section 5.
                </li>
                <li>
                  <b>Telegram,</b> only if you connect the bot: drafts and notifications are delivered to your chat.
                </li>
                <li>
                  <b>Authorities,</b> only where the operator is legally required to.
                </li>
              </ul>
              <p>Your information is never sold or rented.</p>
            </>
          ),
        },
        {
          id: "security",
          h: "Storage and security",
          body: (
            <ul>
              <li>Data is stored in the operator's database. Uploaded files are kept on the operator's server disk or private storage.</li>
              <li>Mailbox access tokens are encrypted with AES-256-GCM and are never shown to the AI.</li>
              <li>Sign-in uses a secure, HTTP-only session cookie. Every send passes the Send Firewall and your explicit approval.</li>
              <li>No system is perfectly secure. If you think your account is at risk, disconnect the mailbox in Settings and contact the operator.</li>
            </ul>
          ),
        },
        {
          id: "retention",
          h: "How long it's kept",
          body: (
            <LegalTable
              head={["Information", "Kept for"]}
              rows={[
                ["Uploaded files", "24 hours by default, then deleted automatically"],
                ["Inbox summaries", "A few minutes, in memory only"],
                ["Account, drafts, sent-email records, contacts, templates, activity log", "Until you delete them or your account"],
                ["Contact form messages", "Until the operator has dealt with them"],
                ["Everything, after you delete your account", "Erased at once. Mailbox access is revoked with Google or Microsoft and you receive a deletion receipt"],
              ]}
            />
          ),
        },
        {
          id: "cookies",
          h: "Cookies",
          body: (
            <>
              <p>Inboxly uses no advertising or analytics cookies. It uses only:</p>
              <LegalTable
                head={["Cookie", "Purpose"]}
                rows={[
                  [code("inboxly_session"), "Keeps you signed in for up to 30 days."],
                  [code("inboxly_oauth"), "Protects the Google or Microsoft sign-in step for a few minutes, then expires."],
                ]}
              />
            </>
          ),
        },
        {
          id: "choices",
          h: "Your choices and rights",
          body: (
            <ul>
              <li>
                <b>See your activity</b> on the Status page, and your learned style rules on Insights.
              </li>
              <li>
                <b>Correct</b> your name, language, signature and contacts in Settings and Contacts.
              </li>
              <li>
                <b>Turn off</b> inbox reading, disconnect a mailbox, or disconnect Telegram in Settings. You can also remove access from your{" "}
                <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
                  Google account
                </a>{" "}
                or{" "}
                <a href="https://account.live.com/consent/Manage" target="_blank" rel="noreferrer">
                  Microsoft account
                </a>
                .
              </li>
              <li>
                <b>Delete everything</b> with Settings, then Delete account.
              </li>
              <li>Depending on where you live, you may have further rights, such as getting a copy of your data. Ask the operator using the contact page.</li>
            </ul>
          ),
        },
        {
          id: "children",
          h: "Children",
          body: <p>Inboxly is not meant for children under 13, or under the minimum age for digital consent where you live. If you believe a child has used it, contact the operator and the account will be deleted.</p>,
        },
        {
          id: "changes",
          h: "Changes to this policy",
          body: <p>If this policy changes, the date at the top will change. Significant changes will be shown in the app before they take effect.</p>,
        },
        {
          id: "contact",
          h: "Contact",
          body: (
            <p>
              Questions about privacy? Use the <Link href="/contact">contact page</Link> and choose “Other”.
            </p>
          ),
        },
      ]}
    />
  );
}
