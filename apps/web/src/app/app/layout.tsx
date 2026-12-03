import Link from "next/link";
import { BookOpen, FlaskConical, LogOut, PlugZap } from "@/components/icons";
import { and, db, drafts, eq, mailboxAccounts, sql } from "@inboxly/db";
import { AppNav, MobileNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";
import { NotificationsBell } from "@/components/notifications";
import { Badge } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const mailboxes = await db().select().from(mailboxAccounts).where(eq(mailboxAccounts.userId, user.id));
  const active = mailboxes.find((m) => m.status === "connected");
  const broken = mailboxes.find((m) => m.status === "needs_reconnect");
  const counts = await db()
    .select({ state: drafts.state, n: sql<number>`count(*)::int` })
    .from(drafts)
    .where(and(eq(drafts.userId, user.id), sql`${drafts.state} IN ('READY_FOR_REVIEW','NEEDS_CLARIFICATION')`))
    .groupBy(drafts.state);
  const review = counts.find((c) => c.state === "READY_FOR_REVIEW")?.n ?? 0;
  const questions = counts.find((c) => c.state === "NEEDS_CLARIFICATION")?.n ?? 0;
  const displayName = user.name ?? user.email.split("@")[0]!;
  const initials = displayName.slice(0, 1).toUpperCase();

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden border-r border-ink-200/80 bg-white px-3 py-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <Logo href="/app" className="px-2.5" />
        <div className="mt-7 flex-1">
          <AppNav counts={{ review, questions }} />
        </div>
        <div className="space-y-3 border-t border-ink-100 pt-4">
          <Link href="/guide" className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm text-ink-600 transition-colors hover:bg-ink-900/[0.04] hover:text-ink-900">
            <BookOpen className="size-4 text-ink-400" /> How to use Inboxly
          </Link>
          <div className="px-3">
            <p className="text-xs text-ink-400">Sending from</p>
            {active ? (
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] font-medium text-ink-800">
                {active.provider === "demo" && <FlaskConical className="size-3.5 shrink-0 text-ink-400" />}
                <span className="truncate">{active.address}</span>
              </p>
            ) : (
              <Link href="/app/settings" className="mt-0.5 flex items-center gap-1.5 text-[13px] font-medium text-brand-700 hover:underline">
                <PlugZap className="size-4" /> Connect a mailbox
              </Link>
            )}
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-ink-200/80 bg-paper">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-8">
            <div className="lg:hidden">
              <Logo href="/app" />
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              {active?.provider === "demo" && (
                <Badge tone="gray">
                  <FlaskConical className="size-3" /> Demo sandbox. Nothing is really sent.
                </Badge>
              )}
              {broken && (
                <Link href="/app/settings">
                  <Badge tone="red">
                    <PlugZap className="size-3" /> Reconnect {broken.address}
                  </Badge>
                </Link>
              )}
            </div>
            <div className="flex items-center gap-1">
              <NotificationsBell />
              <div className="ml-2 flex items-center gap-3 border-l border-ink-200 pl-3">
                <div className="hidden text-right sm:block">
                  <p className="text-sm leading-tight font-semibold text-ink-900">{displayName}</p>
                  <p className="text-xs leading-tight text-ink-500">{user.email}</p>
                </div>
                <div className="grid size-9 place-items-center rounded-full bg-ink-900 font-display text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_0_0_1px_var(--color-ink-950)]">
                  {initials}
                </div>
                <form action="/api/auth/logout" method="post">
                  <button className="grid size-9 place-items-center rounded-[10px] text-ink-500 transition-colors hover:bg-ink-900/[0.05] hover:text-ink-900" aria-label="Sign out" title="Sign out">
                    <LogOut className="size-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
          <MobileNav />
        </header>
        <main className="mx-auto max-w-6xl animate-fade-up px-4 py-9 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
