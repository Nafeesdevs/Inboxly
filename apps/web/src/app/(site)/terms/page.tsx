import Link from "next/link";
import { LegalPage } from "@/components/site/legal";

export const metadata = { title: "Terms and conditions", description: "The rules for using Inboxly AI." };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and conditions"
      updated="25 November 2026"
      intro="These terms explain how Inboxly may be used. In short: it's your email and your decision to send it, use it for your own messages, and don't use it to spam or harm anyone."
      sections={[
        {
          id: "agreement",
          h: "Agreeing to these terms",
          body: (
            <p>
              By creating an account or using Inboxly you agree to these terms and to the <Link href="/privacy">privacy policy</Link>. Inboxly can be run by anyone; the person or
              organisation running the copy you use (the <b>operator</b>) provides it to you under these terms.
            </p>
          ),
        },
        {
          id: "service",
          h: "What Inboxly does",
          body: (
            <>
              <p>
                Inboxly turns short instructions, in English and several Indian and other languages, into email drafts. It checks the facts in each draft against what you provided,
                runs a set of safety checks, and sends the email from your connected Gmail or Outlook account only after you approve it. It can also summarise your inbox, suggest
                replies, prepare scheduled drafts from templates, and do the same things through a Telegram bot.
              </p>
              <p>A demo mode with a sample mailbox is available. Nothing is really sent in demo mode.</p>
            </>
          ),
        },
        {
          id: "account",
          h: "Your account and connections",
          body: (
            <ul>
              <li>You sign in with Google or Microsoft and must keep that account secure. You're responsible for activity in your Inboxly account.</li>
              <li>You may only connect mailboxes and Telegram chats that you own or are authorised to use.</li>
              <li>You can disconnect a mailbox or Telegram, or delete your account, at any time in Settings.</li>
            </ul>
          ),
        },
        {
          id: "responsibility",
          h: "You decide what is sent",
          body: (
            <>
              <p>
                Every email is sent only when you approve it, and you are responsible for the emails sent from your account. Read each draft before approving it. Fact-Lock and the
                Send Firewall catch many mistakes, such as invented facts, unexpected recipients and sensitive numbers, but they can't guarantee that a draft is correct or
                appropriate.
              </p>
              <p>Scheduled templates create drafts. They do not send anything on their own.</p>
            </>
          ),
        },
        {
          id: "use",
          h: "Acceptable use",
          body: (
            <>
              <p>You may not use Inboxly to:</p>
              <ul>
                <li>send spam, bulk unsolicited email, or chain messages;</li>
                <li>send phishing, malware, scams, or messages that impersonate someone else;</li>
                <li>harass, threaten or abuse anyone, or send unlawful content;</li>
                <li>share other people's personal or sensitive information without a lawful reason;</li>
                <li>get around sending limits, the Send Firewall or other safety checks, or interfere with the service;</li>
                <li>break the terms of Google, Microsoft, Telegram or the AI provider in use.</li>
              </ul>
            </>
          ),
        },
        {
          id: "content",
          h: "Your content and AI output",
          body: (
            <>
              <p>
                You keep ownership of what you write, upload and send, and of the drafts produced for you. You give the operator permission to process that content only to provide
                the service.
              </p>
              <p>
                Drafts, summaries and suggested replies are produced by AI and may contain mistakes. Treat them as suggestions and check anything important before you rely on it.
              </p>
            </>
          ),
        },
        {
          id: "third-party",
          h: "Other services",
          body: (
            <p>
              Inboxly works with Google, Microsoft, Telegram and an AI provider such as Groq, Google Gemini or Anthropic. Their own terms and limits apply. Free tiers in particular
              have usage limits, so AI features may sometimes be busy or unavailable. When that happens Inboxly says so and nothing is sent.
            </p>
          ),
        },
        {
          id: "limits",
          h: "Limits and suspension",
          body: (
            <p>
              The operator may apply daily sending limits and may pause an account that appears compromised or is being misused. Where possible, you'll be told why and how to
              restore access.
            </p>
          ),
        },
        {
          id: "license",
          h: "Open-source licence",
          body: (
            <p>
              Inboxly's source code is available under the MIT License. That licence governs your rights to copy, change and run the software. These terms govern the use of a
              running copy of it.
            </p>
          ),
        },
        {
          id: "warranty",
          h: "No warranty and limits on liability",
          body: (
            <>
              <p>
                Inboxly is provided “as is” and “as available”, without warranties of any kind, including that it will be uninterrupted, error-free, or that drafts will be accurate.
              </p>
              <p>
                To the extent the law allows, the operator and the software's contributors are not liable for indirect or consequential losses, or for losses caused by emails you
                approved, by third-party services, or by events outside their reasonable control. Nothing in these terms limits liability that cannot be limited by law.
              </p>
            </>
          ),
        },
        {
          id: "ending",
          h: "Ending your use",
          body: (
            <p>
              You can stop using Inboxly and delete your account at any time. The operator may end access for serious or repeated breaches of these terms. Sections 6, 10 and 13
              continue to apply after that.
            </p>
          ),
        },
        {
          id: "changes",
          h: "Changes",
          body: <p>If these terms change, the date at the top will change, and significant changes will be shown in the app before they take effect. Continuing to use Inboxly after that means you accept them.</p>,
        },
        {
          id: "law",
          h: "Governing law",
          body: <p>These terms are governed by the laws of the place where the operator is established, without affecting any protection you have under the laws of where you live.</p>,
        },
        {
          id: "contact",
          h: "Contact",
          body: (
            <p>
              Questions about these terms? Use the <Link href="/contact">contact page</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
