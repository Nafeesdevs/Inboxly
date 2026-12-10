import Link from "next/link";
import { Logo } from "../logo";

const COLS = [
  {
    title: "Product",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/#how", label: "How it works" },
      { href: "/#security", label: "Security" },
      { href: "/#faq", label: "Questions" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/guide", label: "User guide" },
      { href: "/guide#cookbook", label: "Example commands" },
      { href: "/guide#telegram", label: "Telegram bot" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms and conditions" },
      { href: "/login", label: "Sign in" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-ink-200/80 bg-white">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-5 py-14 sm:grid-cols-3 sm:px-8 md:grid-cols-[1.5fr_repeat(3,1fr)] md:gap-12 md:py-16">
        <div className="col-span-2 sm:col-span-3 md:col-span-1">
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-500">
            Write emails the way you talk, in any language. Inboxly checks every fact and waits for your approval before anything is sent.
          </p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-semibold text-ink-900">{c.title}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-ink-500 transition-colors hover:text-ink-950">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-ink-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-ink-400 sm:px-8">
          <p>© {new Date().getFullYear()} Inboxly AI. Open-source project.</p>
          <p>Gmail is a trademark of Google LLC. Outlook is a trademark of Microsoft. Telegram is a trademark of Telegram FZ-LLC. Inboxly is not affiliated with them.</p>
        </div>
      </div>
    </footer>
  );
}
