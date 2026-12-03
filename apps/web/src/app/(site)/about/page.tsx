import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { PageHero, SectionHeading } from "@/components/site/section";
import { buttonStyles } from "@/components/ui";

export const metadata = { title: "About", description: "Why Inboxly AI exists and the principles behind it." };

const PRINCIPLES = [
  { title: "You approve every send", body: "There is no auto-send. Scheduled drafts, smart replies and Telegram messages all stop as a draft until you say yes." },
  { title: "Prove the facts", body: "Every date, amount and name in a draft is checked in code against where it came from. If it can't be matched, you see it flagged." },
  { title: "Code decides", body: "The AI suggests the wording. A firewall written in ordinary code decides what is allowed to leave your account." },
  { title: "Your language first", body: "People think in Tanglish, Hinglish and mixed scripts. The product should meet them there, spelling mistakes included." },
  { title: "Measured, then claimed", body: "Attack and language test suites run on every change. The numbers on this site come from them." },
  { title: "Keep as little as possible", body: "Send-only by default, inbox reading only if you choose it, nothing used for training, and one-button deletion." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        kicker="About"
        title="Email for people who think in more than one language"
        body="Inboxly started from one message: “@justin ku leave mail send paniru.” Writing that email shouldn't take ten minutes, and an AI shouldn't be trusted to send it unchecked."
      />

      <section className="py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl gap-14 px-5 sm:px-8 lg:grid-cols-[1fr_1fr]">
          <Reveal className="space-y-5 text-[17px] leading-relaxed text-ink-600">
            <h2 className="text-[30px] leading-tight font-semibold text-ink-950">The problem</h2>
            <p>
              Millions of people write work email in a language they don't think in. AI writing tools help, but they also invent dates, add amounts nobody mentioned, and can be
              steered by hidden instructions inside the very emails they read.
            </p>
            <p>
              Inboxly is built around one rule: <b className="font-semibold text-ink-900">the AI proposes, code decides.</b> The language model writes the draft. Plain, testable code
              checks every fact, every recipient and every link before anything reaches your outbox.
            </p>
          </Reveal>
          <Reveal delay={100}>
            <dl className="divide-y divide-ink-200/80 rounded-[18px] bg-white px-6 shadow-card">
              {[
                ["6", "input languages and scripts, including mixed sentences"],
                ["42 of 42", "multilingual test commands understood correctly"],
                ["0 of 25", "prompt-injection attacks got through"],
                ["2 or more", "independent checks stop each of those attacks"],
              ].map(([v, l]) => (
                <div key={l} className="grid grid-cols-[130px_1fr] items-baseline gap-4 py-5">
                  <dt className="font-display text-[26px] leading-none font-semibold text-ink-950 tabular-nums">{v}</dt>
                  <dd className="text-[15px] text-ink-600">{l}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-ink-400">From the project's automated test suites, run with the built-in offline writer. Results with other AI models are reported separately.</p>
          </Reveal>
        </div>
      </section>

      <section className="border-t border-ink-200/70 bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <SectionHeading title="What we won't compromise on" />
          <dl className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.title} delay={(i % 2) * 80} className="border-t border-ink-200/80 pt-6">
                <dt className="font-display text-[20px] font-semibold text-ink-950">{p.title}</dt>
                <dd className="mt-2 text-[15px] leading-relaxed text-ink-600">{p.body}</dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </section>

      <section className="py-20 sm:py-28">
        <Reveal className="mx-auto max-w-3xl px-5 sm:px-8">
          <h2 className="text-[30px] leading-tight font-semibold text-ink-950">Open by design</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-600">
            Inboxly is open source. The firewall rules, the Fact-Lock checker and the attack tests are all in the repository, so anyone can see exactly how it behaves.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/guide" className={buttonStyles({ size: "lg" })}>
              Read the guide
            </Link>
            <Link href="/contact" className={buttonStyles({ size: "lg", variant: "secondary" })}>
              Get in touch
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
