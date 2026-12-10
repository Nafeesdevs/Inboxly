import Link from "next/link";
import { CalendarClock, FileText, Mail } from "@/components/icons";
import { Badge, buttonStyles, Card, cn, EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime, languageLabel, STATE_LABELS, timeAgo } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { DRAFT_TABS, listDrafts } from "@/lib/views";

export const metadata = { title: "Drafts & sent" };

export default async function DraftsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { tab: rawTab } = await searchParams;
  const tab = rawTab && DRAFT_TABS[rawTab] ? rawTab : "review";
  const items = await listDrafts(user.id, DRAFT_TABS[tab]!.states, 100);

  return (
    <div>
      <PageHeader
        title="Drafts & sent"
        subtitle="Everything Inboxly drafted for you, with its current state."
        action={
          <Link href="/app" className={buttonStyles()}>
            <Mail className="size-4" /> New email
          </Link>
        }
      />
      <div className="mb-5 flex flex-wrap gap-1.5">
        {Object.entries(DRAFT_TABS).map(([key, t]) => (
          <Link
            key={key}
            href={`/app/drafts?tab=${key}`}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition",
              key === tab ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-ink-700 ring-ink-200 hover:ring-brand-300",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <Card>
        {items.length === 0 ? (
          <EmptyState icon={<FileText className="size-5" />} title="Nothing here" body="Drafts in this state will show up here." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {items.map((d) => {
              const st = STATE_LABELS[d.state]!;
              return (
                <li key={d.id}>
                  <Link href={`/app/drafts/${d.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-ink-50">
                    <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                      <p className="truncate font-medium text-ink-900">{d.subject || "(no subject yet)"}</p>
                      <p className="mt-0.5 truncate text-sm text-ink-500">
                        To {d.to.map((t) => t.name).join(", ") || "no one yet"}. You said “{d.command}”
                      </p>
                    </div>
                    <Badge tone="gray">{languageLabel(d.language)}</Badge>
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <span className="ml-auto flex items-center justify-end gap-1 text-xs text-ink-500 sm:ml-0 sm:w-40">
                      {d.sentAt ? (
                        `Sent ${formatDateTime(d.sentAt, user.timezone)}`
                      ) : d.sendAt && ["QUEUED", "APPROVED"].includes(d.state) ? (
                        <>
                          <CalendarClock className="size-3.5" /> {formatDateTime(d.sendAt, user.timezone)}
                        </>
                      ) : (
                        timeAgo(d.updatedAt)
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
