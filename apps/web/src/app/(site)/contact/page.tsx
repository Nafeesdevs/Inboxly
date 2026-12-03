import Link from "next/link";
import { ContactForm } from "@/components/site/contact-form";
import { Reveal } from "@/components/reveal";
import { PageHero } from "@/components/site/section";

export const metadata = { title: "Contact", description: "Questions, feedback or bugs. Get in touch with the Inboxly team." };

export default function ContactPage() {
  return (
    <>
      <PageHero
        kicker="Contact"
        title="Write to us"
        body="Questions, feedback, a bug, or a language you'd like us to support. Send a message and we'll reply by email."
      />
      <section className="py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_1.35fr]">
          <Reveal>
            <dl className="divide-y divide-ink-200/80 border-y border-ink-200/80">
              <div className="py-5">
                <dt className="font-semibold text-ink-900">How do I…?</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-ink-600">
                  Most how-to questions are answered in the{" "}
                  <Link href="/guide" className="font-medium text-brand-700 underline decoration-brand-200 underline-offset-4 hover:decoration-brand-500">
                    user guide
                  </Link>
                  .
                </dd>
              </div>
              <div className="py-5">
                <dt className="font-semibold text-ink-900">Reporting a bug</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-ink-600">Choose “Bug report” and tell us what you typed and what happened.</dd>
              </div>
              <div className="py-5">
                <dt className="font-semibold text-ink-900">Feedback</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-ink-600">If something felt slow, confusing or wrong, that's the most useful message we get.</dd>
              </div>
            </dl>
            <p className="mt-5 text-sm leading-relaxed text-ink-400">We usually reply within two working days. Your message is stored only so we can answer it.</p>
          </Reveal>
          <Reveal delay={100}>
            <ContactForm />
          </Reveal>
        </div>
      </section>
    </>
  );
}
