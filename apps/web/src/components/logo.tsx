import Link from "next/link";
import { cn } from "./ui";

/** Envelope on an ink tile, with a postmark ring — the letter has been checked. */
export function LogoMark({ className, inverted }: { className?: string; inverted?: boolean }) {
  const tile = inverted ? "#ffffff" : "#1a2238";
  const line = inverted ? "#1a2238" : "#ffffff";
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8.5" fill={tile} />
      <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="none" stroke={inverted ? "rgb(26 34 56 / .12)" : "rgb(255 255 255 / .14)"} />
      <rect x="7" y="10" width="15.5" height="12" rx="2" fill="none" stroke={line} strokeWidth="1.7" />
      <path d="M7.8 11.2 14.75 16.4 21.7 11.2" fill="none" stroke={line} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="23" cy="20.5" r="4.6" fill={tile} />
      <circle cx="23" cy="20.5" r="3.6" fill="none" stroke="#2d4be0" strokeWidth="1.6" />
      <path d="m21.4 20.6 1.1 1.1 2.1-2.2" fill="none" stroke="#2d4be0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ href = "/", className, light }: { href?: string; className?: string; light?: boolean }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5 rounded-lg", className)} aria-label="Inboxly AI home">
      <LogoMark inverted={light} />
      <span className={cn("font-display text-[19px] font-semibold tracking-[-0.03em]", light ? "text-white" : "text-ink-950")}>
        Inboxly<span className={cn("ml-1 font-normal", light ? "text-white/60" : "text-ink-400")}>AI</span>
      </span>
    </Link>
  );
}
