import Link from "next/link";
import { CircleHelp, Inbox } from "@/components/icons";
import { getDefaultMailbox } from "@inboxly/core";
import { and, db, drafts, editEvents, eq, gte, inArray, sql } from "@inboxly/db";
import { Composer } from "@/components/composer";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { languageLabel, STATE_LABELS, timeAgo } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { listDrafts } from "@/lib/views";

export const metadata = { title: "Compose" };

const DEMO_TOUR = [
  { title: "Write in your language", body: "Tap an example below, or type Tanglish, Hindi, Tamil or Spanish.", href: "/app" },
  { title: "Review a reply", body: "Every date and promise links to where it came from.", href: "/app/drafts?tab=review" },
  { title: "See Fact-Lock at work", body: "“Project update” has a promise you never made. It's blocked.", href: "/app/drafts?tab=review" },
  { title: "See the Send Firewall", body: "A file tried to add an outside address. It was stopped.", href: "/app/drafts?tab=cancelled" },
  { title: "Summarize the inbox", body: "Get an overview and smart replies, in any language.", href: "/app/inbox" },
  { title: "Templates and daily drafts", body: "A standup draft is scheduled for weekdays at 9:30.", href: "/app/templates" },
  { title: "What it learned", body: "The edits you make per draft fall week after week.", href: "/app/insights" },
  { title: "Connect Telegram", body: "Do all of this from a chat.", href: "/app/settings" },
];

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ followup?: string }> }) {
  const user = await requireUser();
  const { followup } = await searchParams;
  const mailbox = await getDefaultMailbox(user.id);
  const pending = await listDrafts(user.id, ["NEEDS_CLARIFICATION", "READY_FOR_REVIEW"], 6);

  let prefill: string | undefined;
  if (followup) {
    const [d] = await db()
      .select()
      .from(drafts)
      .where(and(eq(drafts.id, followup), eq(drafts.userId, user.id)));
    if (d?.to[0]) prefill = `Send a polite follow-up to ${d.to[0].email} about "${d.subject}"`;
  }

  const firstName = (user.name ?? "").split(" ")[0];
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [sentWeek] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(drafts)
    .where(and(eq(drafts.userId, user.id), eq(drafts.state, "SENT"), gte(drafts.sentAt, weekAgo)));
  const [scheduled] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(drafts)
    .where(and(eq(drafts.userId, user.id), inArray(drafts.state, ["QUEUED", "APPROVED"])));
  const [edit] = await db()
    .select({ v: sql<number | null>`round(avg(${editEvents.editDistancePct})::numeric, 1)::float` })
    .from(editEvents)
    .where(and(eq(editEvents.userId, user.id), gte(editEvents.createdAt, weekAgo)));
  const stats = [
    { label: "Sent this week", value: sentWeek?.n ?? 0, href: "/app/drafts?tab=sent" },
    { label: "Waiting on you", value: pending.length, href: "/app/drafts?tab=review" },
    { label: "Scheduled", value: scheduled?.n ?? 0, href: "/app/drafts?tab=scheduled" },
    { label: "Edits per draft", value: edit?.v != null ? `${edit.v}%` : "None yet", href: "/app/insights" },
  ];

  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_300px]">
      <div className="min-w-0">
        <PageHeader
          title={firstName ? `Hi ${firstName}` : "Compose"}
          subtitle="Say what you need in any language. Inboxly drafts it, checks every fact, and waits for your approval before anything is sent."
        />
        <Card className="mb-6 grid grid-cols-2 divide-ink-100 overflow-hidden lg:grid-cols-4 lg:divide-x">
          {stats.map((st) => (
            <Link key={st.label} href={st.href} className="group px-5 py-4 transition-colors hover:bg-ink-50/70">
              <p className="text-[13px] text-ink-500 group-hover:text-ink-700">{st.label}</p>
              <p className="mt-1.5 font-display text-[26px] leading-none font-semibold text-ink-950 tabular-nums">{st.value}</p>
            </Link>
          ))}
        </Card>
        <Composer prefill={prefill} hasMailbox={!!mailbox} />
      </div>

      <aside className="space-y-4">
        {user.authProvider === "demo" && (
          <Card className="p-5">
            <p className="font-display text-[17px] font-semibold text-ink-950">Demo tour</p>
            <p className="mt-1 text-[13px] text-ink-500">This sandbox has a month of sample history. Nothing is ever really sent.</p>
            <ol className="mt-4 space-y-2.5 text-sm">
              {DEMO_TOUR.map((step, i) => (
                <li key={step.href + i}>
                  <Link href={step.href} className="group flex gap-3">
                    <span className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-ink-100 text-[11px] font-semibold text-ink-600 tabular-nums">{i + 1}</span>
                    <span>
                      <span className="font-medium text-ink-900 group-hover:text-brand-700">{step.title}</span>
                      <span className="block text-[13px] text-ink-500">{step.body}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        )}
        <Card>
          <CardHeader title="Waiting on you" icon={<Inbox className="size-4" />} />
          <ul className="divide-y divide-ink-100">
            {pending.length === 0 && <li className="px-5 py-6 text-sm text-ink-500">Nothing is waiting for you.</li>}
            {pending.map((d) => {
              const st = STATE_LABELS[d.state]!;
              return (
                <li key={d.id}>
                  <Link href={`/app/drafts/${d.id}`} className="block px-5 py-3 hover:bg-ink-50">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={st.tone}>{d.state === "NEEDS_CLARIFICATION" ? <CircleHelp className="size-3" /> : null}{st.label}</Badge>
                      <span className="text-[11px] text-ink-400">{timeAgo(d.updatedAt)}</span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-medium text-ink-900">{d.subject || d.command}</p>
                    <p className="truncate text-xs text-ink-500">
                      {d.to.map((t) => t.name).join(", ") || "No recipient yet"}, {languageLabel(d.language)}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/app/drafts" className="flex items-center justify-center gap-1 border-t border-ink-100 py-3 text-[13px] font-medium text-brand-700 hover:bg-ink-50">
            All drafts
          </Link>
        </Card>

        <Card className="p-5 text-sm">
          <p className="font-semibold text-ink-900">Tips</p>
          <ul className="mt-2 space-y-2 text-ink-500">
            <li>
              Use <b className="text-ink-700">@name</b> for contacts. Tamil or Hindi script works too.
            </li>
            <li>
              “naalaiku kaalai 9 mani anuppu” schedules it for 9 AM in <b className="text-ink-700">{user.timezone}</b>.
            </li>
            <li>“remind me if no reply in 3 days” sets a follow-up.</li>
            <li>Attach a file and say “only the first 10 lines”.</li>
          </ul>
        </Card>
      </aside>
    </div>
  );
}
