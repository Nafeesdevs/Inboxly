import Link from "next/link";
import { env } from "@inboxly/shared";
import { ChevronDown, Key, Lock, ShieldCheck, Trash2 } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import { Bento } from "@/components/site/bento";
import { LetterDemo } from "@/components/site/letter-demo";
import { SectionHeading } from "@/components/site/section";
import { buttonStyles } from "@/components/ui";

export const dynamic = "force-dynamic";

const STEPS = [
  { title: "Connect your mailbox", body: "Sign in with Google or Microsoft. Inboxly asks only for permission to send. Reading your inbox is a separate choice you can make later." },
  { title: "Type what you want to say", body: "“@justin ku naalaiku leave mail anupu.” Any language, any spelling. Attach a file if you need to." },
  { title: "Check the verified draft", body: "Each fact is underlined with where it came from. Change the tone, edit anything, or answer the one question Inboxly asks when it's unsure." },
  { title: "Approve, with time to undo", body: "The firewall runs once more, then the email leaves from your own Gmail or Outlook. Undo stays open for a few seconds." },
];

const AUDIENCE = [
  { who: "People at work", what: "Leave requests, status reports and follow-ups in seconds, written from the language you think in." },
  { who: "Students", what: "Polite emails to professors and placement cells, with the right part of the right file attached." },
  { who: "Small business owners", what: "Quotes, invoices and payment reminders where the amount is always exactly the one you said." },
];

const FAQ = [
  { q: "Does Inboxly ever send without me?", a: "No. Every email, including scheduled daily drafts, smart replies and messages from Telegram, stops as a draft until you approve it. There is no auto-send setting." },
  { q: "Can it read my inbox?", a: "Only if you allow it. Sending needs the send permission alone. Inbox summaries ask for read access separately, and emails are read by an AI that has no ability to send or change anything. They aren't stored." },
  { q: "What happens if the AI makes something up?", a: "Fact-Lock compares each claim in the draft with your words, your file or the email you're answering. Anything unsupported is flagged and sending is blocked until you remove or confirm it." },
  { q: "Can a malicious email trick it into sending something?", a: "We test against 25 prompt-injection attacks, such as hidden instructions in emails and files that try to add recipients or links. Each one is stopped by at least two separate checks." },
  { q: "Which languages does it understand?", a: "English, Tamil, Hindi and Spanish, their romanised forms like Tanglish and Hinglish, and sentences that mix them. Emails can be written in English or any of these." },
  { q: "Is it free?", a: "Yes. Inboxly is open source and runs on your own computer or server. It works offline with the built-in writer, or with Groq or Gemini, which both have free tiers." },
  { q: "How do I delete everything?", a: "Settings, then Delete account. Access to your mailbox is revoked, your data is erased, and you get a deletion receipt." },
];

export default function LandingPage() {
  const demo = env().DEMO_MODE;
  return (
    <>
      {/* Hero */}
      <section className="relative">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-12 pb-24 sm:px-8 lg:grid-cols-[1fr_1.02fr] lg:gap-10 lg:pt-20 lg:pb-32">
          <div>
            <h1 className="animate-fade-up text-[46px] leading-[0.98] font-semibold tracking-[-0.035em] text-ink-950 sm:text-[68px]">
              Type it the way you'd say it. Send an email you'd sign.
            </h1>
            <p className="mt-6 max-w-[33rem] animate-fade-up text-[18px] leading-relaxed text-ink-500 [animation-delay:80ms]">
              Inboxly turns a quick line in Tanglish, Hinglish, Tamil, Hindi, Spanish or English into a well-written email, checks every date, name and amount against what you
              said, and waits for your approval before it leaves Gmail or Outlook.
            </p>
            <div className="mt-9 flex animate-fade-up flex-wrap items-center gap-3 [animation-delay:160ms]">
              {demo ? (
                <form action="/api/auth/demo" method="post">
                  <button className={buttonStyles({ size: "lg" })}>Try the live demo</button>
                </form>
              ) : (
                <Link href="/login" className={buttonStyles({ size: "lg" })}>
                  Get started
                </Link>
              )}
              <Link href="#how" className={buttonStyles({ variant: "secondary", size: "lg" })}>
                See how it works
              </Link>
            </div>
            <p className="mt-6 animate-fade-up text-sm text-ink-400 [animation-delay:240ms]">Free and open source. Nothing is sent without your approval.</p>
          </div>
          <div className="animate-fade-up [animation-delay:200ms]">
            <LetterDemo />
          </div>
        </div>
      </section>

      {/* Works with */}
      <section className="border-y border-ink-200/70 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-10 gap-y-3 px-5 py-6 text-[15px] sm:px-8">
          <p className="text-ink-500">
            Works with <span className="font-semibold text-ink-900">Gmail</span>, <span className="font-semibold text-ink-900">Outlook</span> and{" "}
            <span className="font-semibold text-ink-900">Telegram</span>.
          </p>
          <p className="text-ink-500">
            Understands <span className="text-ink-900">English, Tanglish, தமிழ், Hinglish, हिन्दी and Español</span>.
          </p>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <SectionHeading
            title="Everything between a quick thought and a sent email"
            body="Writing is the easy part for an AI. Inboxly also checks its own work, keeps you in control of every send, and shows you why each line is there."
          />
          <div className="mt-14">
            <Bento />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 border-t border-ink-200/70 bg-white py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <SectionHeading title="Four steps, the same every time" body="No prompts to learn. Write to it the way you'd message a colleague." />
          <ol className="mt-16 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 90} className="relative">
                {i < STEPS.length - 1 && <span aria-hidden className="absolute top-6 left-16 hidden h-px w-[calc(100%-3rem)] bg-ink-200 lg:block" />}
                <span className="key-paper relative grid size-12 place-items-center rounded-[12px] font-display text-[20px] font-semibold text-ink-950">{i + 1}</span>
                <h3 className="mt-6 text-[19px] leading-snug font-semibold text-ink-950">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-500">{s.body}</p>
              </Reveal>
            ))}
          </ol>
          <Reveal className="mt-14">
            <Link href="/guide" className="text-[15px] font-semibold text-brand-700 underline decoration-brand-200 decoration-2 underline-offset-4 hover:decoration-brand-500">
              Read the full user guide
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="scroll-mt-20 bg-ink-950 py-24 text-white sm:py-32">
        <div className="mx-auto grid max-w-6xl gap-16 px-5 sm:px-8 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <h2 className="text-[34px] leading-[1.08] font-semibold sm:text-[44px]">The AI writes. Plain code decides what's allowed to leave.</h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-ink-300">
              The model never holds your mailbox keys. Every send passes checks written in ordinary, testable code, and those checks don't take instructions from anyone.
            </p>
            <ul className="mt-10 space-y-6">
              {[
                { icon: Key, t: "Least permission", b: "Send-only by default. Reading your inbox is a separate permission you can turn off any time." },
                { icon: ShieldCheck, t: "Reading in quarantine", b: "Emails and files are read by an AI with no tools, so hidden instructions have nothing to act on." },
                { icon: Trash2, t: "Delete everything", b: "One button revokes access, erases your data and gives you a deletion receipt." },
              ].map(({ icon: I, t, b }) => (
                <li key={t} className="flex gap-4">
                  <I className="mt-0.5 size-5 shrink-0 text-ink-400" />
                  <div>
                    <p className="font-semibold">{t}</p>
                    <p className="mt-1 text-[15px] leading-relaxed text-ink-400">{b}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={120}>
            <dl className="divide-y divide-white/10 rounded-[20px] bg-white/[0.04] px-7 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
              {[
                ["0 of 25", "prompt-injection attacks got through in our test suite. Each was stopped by at least two separate checks."],
                ["11", "firewall checks run on every single send, including scheduled drafts and Telegram."],
                ["AES-256", "encryption for your mailbox access tokens while they're stored."],
                ["24 hours", "until files you upload are deleted automatically. Deleting your account erases everything else straight away."],
              ].map(([v, l]) => (
                <div key={v} className="grid gap-2 py-7 sm:grid-cols-[150px_1fr] sm:gap-6">
                  <dt className="font-display text-[30px] leading-none font-semibold tabular-nums">{v}</dt>
                  <dd className="text-[15px] leading-relaxed text-ink-300">{l}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex items-center gap-2 text-xs text-ink-400">
              <Lock className="size-3.5" /> Results from the project's automated test suites, which run on every change.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Who it's for + cost */}
      <section className="py-24 sm:py-32">
        <div className="mx-auto grid max-w-6xl gap-16 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
          <SectionHeading title="Made for people who think in more than one language" />
          <Reveal delay={80}>
            <dl className="divide-y divide-ink-200/80 border-y border-ink-200/80">
              {AUDIENCE.map((a) => (
                <div key={a.who} className="grid gap-2 py-6 sm:grid-cols-[180px_1fr] sm:gap-8">
                  <dt className="font-display text-[19px] font-semibold text-ink-950">{a.who}</dt>
                  <dd className="text-[15px] leading-relaxed text-ink-600">{a.what}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-10 rounded-[16px] bg-white p-6 shadow-card">
              <p className="font-display text-[19px] font-semibold text-ink-950">Free to use</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-600">
                Inboxly is open source and runs on your own machine with Docker. Use the built-in offline writer, or connect Groq or Gemini, which both offer free tiers. Gmail,
                Outlook and Telegram connections cost nothing.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-ink-200/70 bg-white py-24 sm:py-32">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading title="Questions people ask" body="Something else on your mind? Send us a message from the contact page." />
          <div className="divide-y divide-ink-200/80 border-y border-ink-200/80">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-1">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-[8px] py-4 text-[17px] font-semibold text-ink-950 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown className="size-5 shrink-0 text-ink-400 transition-transform duration-300 group-open:rotate-180" />
                </summary>
                <p className="max-w-2xl pb-5 text-[15px] leading-relaxed text-ink-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 sm:py-28">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Reveal className="flex flex-col items-start justify-between gap-8 rounded-[24px] bg-white p-8 shadow-raised sm:p-12 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="text-[32px] leading-tight font-semibold text-ink-950 sm:text-[40px]">Your first email is one sentence away.</h2>
              <p className="mt-3 text-[17px] leading-relaxed text-ink-500">Try the sandbox with sample contacts, or connect Gmail or Outlook in under a minute.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              {demo && (
                <form action="/api/auth/demo" method="post">
                  <button className={buttonStyles({ size: "lg" })}>Try the live demo</button>
                </form>
              )}
              <Link href="/login" className={buttonStyles({ size: "lg", variant: demo ? "secondary" : "primary" })}>
                Connect your mailbox
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
