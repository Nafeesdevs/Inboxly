import type { ReactNode } from "react";
import { PageHero } from "./section";

export interface LegalSection {
  id: string;
  h: string;
  body: ReactNode;
}

/** Long-form legal document: contents on the side, comfortable reading measure. */
export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: string; sections: LegalSection[] }) {
  return (
    <>
      <PageHero kicker={`Last updated ${updated}`} title={title} body={intro} />
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Contents" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-sm font-semibold text-ink-900">Contents</p>
            <ol className="mt-3 space-y-1 border-l border-ink-200 text-sm">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="-ml-px block border-l-2 border-transparent py-1 pl-4 text-ink-500 transition-colors hover:border-ink-900 hover:text-ink-950">
                    {i + 1}. {s.h}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>
        <article className="max-w-[44rem] space-y-12 text-[16px] leading-[1.75] text-ink-700 [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_a]:decoration-brand-200 [&_a]:underline-offset-4 [&_b]:font-semibold [&_b]:text-ink-900 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="text-[24px] leading-snug font-semibold text-ink-950">
                {i + 1}. {s.h}
              </h2>
              <div className="mt-4 space-y-4">{s.body}</div>
            </section>
          ))}
        </article>
      </div>
    </>
  );
}

/** A simple two-column table for permissions and cookies. */
export function LegalTable({ head, rows }: { head: [string, string]; rows: [ReactNode, ReactNode][] }) {
  return (
    <div className="overflow-hidden rounded-[12px] bg-white shadow-card">
      <table className="w-full text-left text-[14px] leading-relaxed">
        <thead className="bg-paper text-ink-900">
          <tr>
            <th className="w-[42%] px-4 py-2.5 font-semibold">{head[0]}</th>
            <th className="px-4 py-2.5 font-semibold">{head[1]}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100 align-top">
          {rows.map(([a, b], i) => (
            <tr key={i}>
              <td className="px-4 py-3 text-ink-900">{a}</td>
              <td className="px-4 py-3 text-ink-600">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
