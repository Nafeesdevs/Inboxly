import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BadgeCheck, CalendarClock, Inbox, Lightbulb, MessageCircle, Paperclip, PenLine, Settings, ShieldCheck, SlidersHorizontal, Undo2, Users } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/section";
import { buttonStyles } from "@/components/ui";

export const metadata = { title: "User guide", description: "How to use Inboxly AI, step by step, with example commands in many languages." };

const TOC = [
  { id: "start", label: "Getting started" },
  { id: "compose", label: "Write your first email" },
  { id: "review", label: "Review & approve" },
  { id: "files", label: "Send part of a file" },
  { id: "contacts", label: "Contacts & nicknames" },
  { id: "templates", label: "Templates & daily drafts" },
  { id: "inbox", label: "Inbox summary & smart reply" },
  { id: "telegram", label: "Telegram bot" },
  { id: "cookbook", label: "Example commands" },
  { id: "privacy", label: "Privacy controls" },
];

const COOKBOOK: { lang: string; cmd: string; result: string }[] = [
  { lang: "Tanglish", cmd: "@justin ku naalaiku leave mail anupu, fever nu sollu", result: "Leave request to Justin for tomorrow, reason: fever" },
  { lang: "Tanglish", cmd: "priya ku report.pdf la first 10 lines mattum anupu", result: "Email to Priya with only lines 1–10 of report.pdf" },
  { lang: "Tamil", cmd: "மேனேஜருக்கு நாளை வேலைக்கு வர தாமதமாகும் என்று மெயில் அனுப்பு", result: "Running-late email to your manager for tomorrow" },
  { lang: "Hinglish", cmd: "rahul ko bolo meeting friday 3 baje shift ho gayi hai", result: "Meeting moved to Friday, 3:00 PM, email to Rahul" },
  { lang: "Hindi", cmd: "अनीता को धन्यवाद का मेल भेजो, कल की मदद के लिए", result: "Thank-you email to Anita for yesterday's help" },
  { lang: "Spanish", cmd: "envía a Carlos la factura de ₹12,000, vence el 30 de noviembre", result: "Invoice email to Carlos: ₹12,000, due 30 November" },
  { lang: "English", cmd: "remind arun about the rent, keep it short and friendly", result: "Short, friendly rent reminder to Arun" },
  { lang: "English", cmd: "send the totals sheet from budget.xlsx to my manager", result: "Email to your manager with only the Totals sheet" },
];

function Section({ id, icon, title, children }: { id: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Reveal as="section" className="scroll-mt-24">
      <div id={id} className="scroll-mt-24" />
      <div className="flex items-center gap-3">
        <span className="key-paper grid size-10 place-items-center rounded-[10px] text-ink-700">{icon}</span>
        <h2 className="text-[26px] font-semibold text-ink-950">{title}</h2>
      </div>
      <div className="prose-guide mt-5 space-y-4 text-[15px] leading-relaxed text-ink-600">{children}</div>
    </Reveal>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span className="key-paper grid size-6 shrink-0 place-items-center rounded-[6px] text-xs font-semibold text-ink-900">{i + 1}</span>
          <span>{it}</span>
        </li>
      ))}
    </ol>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2.5 rounded-[12px] bg-white p-4 text-sm leading-relaxed text-ink-700 shadow-card">
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-ink-400" /> <span>{children}</span>
    </p>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <code className="rounded-[5px] bg-ink-100 px-1.5 py-0.5 font-mono text-[13px] text-ink-800 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)]">{children}</code>;
}

export default function GuidePage() {
  return (
    <>
      <PageHero kicker="User guide" title="How to use Inboxly" body="Everything you need, from your first email to daily drafts and the Telegram bot. It takes about five minutes to read." />
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[240px_1fr]">
        <nav className="hidden lg:block" aria-label="On this page">
          <div className="sticky top-24">
            <p className="text-sm font-semibold text-ink-900">On this page</p>
            <ul className="mt-3 space-y-1 border-l border-ink-200">
              {TOC.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm text-ink-500 transition-colors hover:border-ink-900 hover:text-ink-950">
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="max-w-3xl space-y-16">
          <Section id="start" icon={<Settings className="size-5" />} title="Getting started">
            <Steps
              items={[
                <>
                  Click <b>Get started</b> and sign in with Google or Microsoft.
                </>,
                <>
                  Allow <b>send email</b>. That's the only permission needed to start. Inboxly can't read your inbox unless you turn that on later.
                </>,
                <>
                  Open <b>Settings</b> to set your time zone and sign-off (e.g. “Thanks, Jhon”).
                </>,
                <>
                  Add a few <b>Contacts</b> with nicknames, or just start typing; Inboxly asks when it's unsure.
                </>,
              ]}
            />
            <Tip>No account yet? Use “Try the live demo” on the home page, a sandbox mailbox where nothing is really sent.</Tip>
          </Section>

          <Section id="compose" icon={<PenLine className="size-5" />} title="Write your first email">
            <p>
              Go to <b>Compose</b> and type what you want, the way you'd say it. Mention people with <Kbd>@name</Kbd>, a nickname or a role like <Kbd>manager</Kbd>.
            </p>
            <div className="well rounded-[12px] px-5 py-4 text-[15px] font-medium text-ink-900">@justin ku naalaiku leave mail anupu, fever nu sollu</div>
            <p>
              Inboxly understands the language, works out “naalaiku” = tomorrow's actual date in your time zone, and drafts a polite English email. If something is missing, like
              which Justin, it asks you one short question instead of guessing.
            </p>
          </Section>

          <Section id="review" icon={<BadgeCheck className="size-5" />} title="Review & approve">
            <ul className="space-y-2.5">
              <li className="flex gap-2.5">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span>
                  <b>Green highlights</b> are facts Inboxly verified against what you said. <b>Red</b> ones aren't supported, remove them or confirm them to continue.
                </span>
              </li>
              <li className="flex gap-2.5">
                <SlidersHorizontal className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>
                  Use the <b>tone control</b> (Formal, Neutral or Friendly) and <b>Keep it short</b>. The draft is rewritten and re-checked in a second.
                </span>
              </li>
              <li className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>
                  The <b>Send Firewall</b> panel lists every check. A red block must be fixed; an amber warning needs a tick from you.
                </span>
              </li>
              <li className="flex gap-2.5">
                <Undo2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>
                  Press <b>Approve &amp; send</b>. You'll see an <b>Undo</b> countdown. Until it ends, nothing has left your account.
                </span>
              </li>
            </ul>
            <Tip>Edit freely. When you make the same change twice (say, changing “Regards” to “Thanks,”), Inboxly offers to remember it as a style rule.</Tip>
          </Section>

          <Section id="files" icon={<Paperclip className="size-5" />} title="Send part of a file">
            <p>Attach a PDF, Word, Excel, CSV or text file in Compose, then say which part:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <Kbd>first 10 lines</Kbd>, <Kbd>lines 20 to 35</Kbd>, <Kbd>last 5 lines</Kbd>
              </li>
              <li>
                <Kbd>page 2</Kbd>, <Kbd>the Totals sheet</Kbd>
              </li>
            </ul>
            <p>The draft shows exactly what will be sent, and Fact-Lock checks that quoted text really comes from your file.</p>
          </Section>

          <Section id="contacts" icon={<Users className="size-5" />} title="Contacts & nicknames">
            <p>
              Give each contact aliases such as <Kbd>Justin</Kbd>, <Kbd>ஜஸ்டின்</Kbd> or <Kbd>boss</Kbd>, and a relationship. Spelling mistakes and Tamil/Hindi script are matched
              phonetically. Inboxly will only email an address you typed or one that's in your contacts; anything new needs your confirmation.
            </p>
          </Section>

          <Section id="templates" icon={<CalendarClock className="size-5" />} title="Templates & daily drafts">
            <Steps
              items={[
                <>
                  Open <b>Templates</b> and pick a preset, or click <b>New</b>.
                </>,
                <>
                  Write the command, using <Kbd>{"{today}"}</Kbd>, <Kbd>{"{tomorrow}"}</Kbd> or <Kbd>{"{weekday}"}</Kbd>. They're filled in when it runs.
                </>,
                <>
                  Choose a schedule, e.g. <b>Weekdays at 18:00</b>. At that time a draft appears in <b>Drafts</b> and you get a notification.
                </>,
                <>
                  Or press <b>Draft now</b> any time. You'll also see your templates as one-tap chips in Compose.
                </>,
              ]}
            />
            <Tip>Scheduled templates only prepare drafts. They never send without your approval.</Tip>
          </Section>

          <Section id="inbox" icon={<Inbox className="size-5" />} title="Inbox summary & smart reply">
            <p>
              Turn on inbox reading from <b>Inbox</b> (one extra permission). You'll get a summary of the last 24 hours in English, Tanglish, Tamil, Hinglish, Hindi or Spanish, with
              filters for <b>Needs reply</b>, <b>Important</b> and <b>Suspicious</b>.
            </p>
            <p>
              Click <b>Smart reply</b> on any email for three suggested replies. Pick a tone, choose one, and it opens as a normal draft in the same conversation, checked against the
              email you're answering. Suspicious emails can't be replied to from here.
            </p>
          </Section>

          <Section id="telegram" icon={<MessageCircle className="size-5" />} title="Telegram bot">
            <Steps
              items={[
                <>
                  Go to <b>Settings</b> and press <b>Connect Telegram</b>. Telegram opens with the Inboxly bot.
                </>,
                <>
                  Tap <b>Start</b>. The chat is connected, and Settings shows it straight away.
                </>,
                <>Message the bot the same way you type in Compose, or send a file with a caption like “send the first 10 lines to priya”.</>,
              ]}
            />
            <p>Every draft arrives with buttons to approve and send, make it formal, friendly or shorter, cancel it, and undo after sending. The bot also understands:</p>
            <ul className="space-y-1.5">
              <li>
                <Kbd>/inbox</Kbd> a summary of new email, with smart replies. Add a language: <Kbd>/inbox tanglish</Kbd>
              </li>
              <li>
                <Kbd>/drafts</Kbd> drafts waiting for you
              </li>
              <li>
                <Kbd>/templates</Kbd> your templates, ready to draft now
              </li>
            </ul>
            <Tip>Drafts that need a careful look, such as a new email address or a flagged fact, can only be approved in the web app.</Tip>
          </Section>

          <section className="scroll-mt-24">
            <div id="cookbook" className="scroll-mt-24" />
            <Reveal>
              <h2 className="text-[26px] font-semibold text-ink-950">Example commands</h2>
              <p className="mt-2 text-ink-500">Copy any of these into Compose. Mix languages freely.</p>
            </Reveal>
            <div className="mt-6 overflow-hidden rounded-[16px] bg-white shadow-card">
              {COOKBOOK.map((c, i) => (
                <Reveal key={i} delay={i * 40} className="grid gap-2 border-b border-ink-100 bg-white p-4 last:border-0 sm:grid-cols-[100px_1fr]">
                  <span className="justify-self-start self-start rounded-[6px] bg-ink-100 px-2 py-0.5 text-center text-xs font-semibold text-ink-700 sm:justify-self-stretch">{c.lang}</span>
                  <div>
                    <p className="text-[15px] font-medium text-ink-900">{c.cmd}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-500">
                      <ArrowRight className="size-3.5 shrink-0 text-ink-400" /> {c.result}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </section>

          <Section id="privacy" icon={<ShieldCheck className="size-5" />} title="Privacy controls">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <b>Status</b> shows every recent action and your mailbox connections.
              </li>
              <li>
                <b>Insights</b> shows what Inboxly has learned about your style; switch any rule off.
              </li>
              <li>
                <b>Settings, then Delete account</b> revokes access, erases your data and gives you a deletion receipt.
              </li>
            </ul>
          </Section>

          <Reveal className="rounded-[18px] bg-white p-8 shadow-raised">
            <h3 className="text-[22px] font-semibold text-ink-950">Still stuck?</h3>
            <p className="mt-1 text-ink-500">Send us a message and we'll help.</p>
            <Link href="/contact" className={buttonStyles({ className: "mt-5" })}>
              Contact us
            </Link>
          </Reveal>
        </div>
      </div>
    </>
  );
}
