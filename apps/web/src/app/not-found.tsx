import Link from "next/link";
import { buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="paper-grain grid min-h-screen place-items-center bg-paper px-6 text-center">
      <div>
        <p className="font-display text-[88px] leading-none font-semibold text-ink-200 tabular-nums">404</p>
        <h1 className="mt-4 text-[28px] font-semibold text-ink-950">This page doesn't exist</h1>
        <p className="mt-2 text-ink-500">The link may be old, or the address may have a typo.</p>
        <div className="mt-7 flex justify-center gap-3">
          <Link href="/" className={buttonStyles({ variant: "secondary" })}>
            Home
          </Link>
          <Link href="/app" className={buttonStyles()}>
            Open the app
          </Link>
        </div>
      </div>
    </div>
  );
}
