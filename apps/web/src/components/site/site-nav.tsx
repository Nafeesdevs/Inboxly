"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "../icons";
import { Logo } from "../logo";
import { buttonStyles, cn } from "../ui";

const LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#how", label: "How it works" },
  { href: "/#security", label: "Security" },
  { href: "/guide", label: "Guide" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function SiteNav({ signedIn }: { signedIn: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-[background-color,border-color] duration-300",
        scrolled || open ? "border-ink-200/80 bg-paper" : "border-transparent bg-paper/0",
      )}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8" aria-label="Main">
        <Logo />
        <ul className="hidden items-center gap-0.5 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className={cn(
                  "rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors hover:bg-ink-900/[0.04] hover:text-ink-950",
                  pathname === l.href ? "text-ink-950" : "text-ink-600",
                )}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden items-center gap-2 lg:flex">
          {signedIn ? (
            <Link href="/app" className={buttonStyles({ size: "sm", className: "h-9 px-4" })}>
              Open the app
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonStyles({ variant: "ghost", size: "sm", className: "h-9 px-3" })}>
                Sign in
              </Link>
              <Link href="/login" className={buttonStyles({ size: "sm", className: "h-9 px-4" })}>
                Get started
              </Link>
            </>
          )}
        </div>
        <button className="key-paper grid size-9 place-items-center rounded-[8px] lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu">
          {open ? <X className="size-4" /> : <Menu className="size-4" />}
        </button>
      </nav>
      {open && (
        <div className="animate-fade-up border-t border-ink-200/80 px-5 pb-5 lg:hidden">
          <ul className="py-2">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="block rounded-[8px] px-3 py-3 text-[15px] font-medium text-ink-800 hover:bg-ink-900/[0.04]">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href={signedIn ? "/app" : "/login"} className={buttonStyles({ className: "w-full" })}>
            {signedIn ? "Open the app" : "Get started"}
          </Link>
        </div>
      )}
    </header>
  );
}
