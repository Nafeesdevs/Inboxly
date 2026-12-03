"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarDays, Inbox, Lock, MailQuestion, RefreshCw, ShieldAlert, Sparkles, X } from "@/components/icons";
import { api, ApiError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { Badge, Button, buttonStyles, Card, cn, EmptyState, Segmented, Skeleton, SkeletonRows } from "./ui";

interface Item {
  id: string;
  from: { name: string; email: string };
  subject: string;
  receivedAt: string;
  summary: string;
  priority: "high" | "normal" | "low";
  needsReply: boolean;
  category: "action" | "meeting" | "fyi" | "promotion" | "suspicious";
  warning: string | null;
}

type Summary =
  | { status: "no_mailbox" }
  | { status: "needs_permission"; provider: string; address: string }
  | { status: "ok"; address: string; provider: string; language: string; generatedAt: string; overview: string; items: Item[] };

const LANGS = [
  { code: "en", label: "English" },
  { code: "ta-Latn", label: "Tanglish" },
  { code: "ta", label: "தமிழ்" },
  { code: "hi-Latn", label: "Hinglish" },
  { code: "hi", label: "हिन्दी" },
  { code: "es", label: "Español" },
];

const FILTERS = [
  { id: "all", label: "All" },
  { id: "reply", label: "Needs reply" },
  { id: "high", label: "Important" },
  { id: "suspicious", label: "Suspicious" },
] as const;

const CATEGORY: Record<Item["category"], { label: string; tone: "violet" | "blue" | "gray" | "amber" | "red" }> = {
  action: { label: "Action", tone: "violet" },
  meeting: { label: "Meeting", tone: "blue" },
  fyi: { label: "FYI", tone: "gray" },
  promotion: { label: "Promotion", tone: "gray" },
  suspicious: { label: "Suspicious", tone: "red" },
};

export function InboxView() {
  const [lang, setLang] = useState("en");
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [replyFor, setReplyFor] = useState<Item | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(null);
      try {
        setData(await api<Summary>(`/api/inbox?lang=${encodeURIComponent(lang)}${refresh ? "&refresh=1" : ""}`));
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Couldn't load your inbox");
      } finally {
        setLoading(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (data?.status === "no_mailbox") {
    return (
      <Card>
        <EmptyState
          icon={<Inbox className="size-5" />}
          title="Connect a mailbox first"
          body="Inbox summaries need a connected Gmail or Outlook account."
          action={
            <a href="/app/settings" className={buttonStyles()}>
              Go to Settings
            </a>
          }
        />
      </Card>
    );
  }
  if (data?.status === "needs_permission") {
    return (
      <Card className="p-8">
        <div className="mx-auto max-w-xl text-center">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-[12px] bg-ink-50 text-ink-600 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.08)]">
            <Lock className="size-5" />
          </div>
          <h2 className="text-lg font-semibold text-ink-950">Allow Inboxly to read new emails</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-500">
            {data.address} is connected with send-only access. To summarise your inbox and suggest replies, grant read access. Emails are read live by a
            quarantined AI with no tools, and never stored.
          </p>
          <a href={`/api/mailboxes/connect/${data.provider}?inboxRead=1`} className={buttonStyles({ className: "mt-5" })}>
            Allow inbox reading
          </a>
          {data.provider === "google" && <p className="mt-3 text-xs text-ink-400">Google calls this a “restricted” permission. It works for up to 100 test users before Google verification.</p>}
        </div>
      </Card>
    );
  }

  const items = data?.status === "ok" ? data.items : [];
  const shown = items.filter((i) =>
    filter === "all" ? true : filter === "reply" ? i.needsReply : filter === "high" ? i.priority === "high" : i.category === "suspicious",
  );
  const counts = { reply: items.filter((i) => i.needsReply).length, high: items.filter((i) => i.priority === "high").length, suspicious: items.filter((i) => i.category === "suspicious").length };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Summary language" options={LANGS.map((l) => ({ value: l.code, label: l.label }))} value={lang} onChange={setLang} />
        <Button variant="secondary" size="sm" onClick={() => void load(true)} loading={loading}>
          {!loading && <RefreshCw className="size-3.5" />} Refresh
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-[10px] bg-rose-50 p-3 text-sm text-rose-800 shadow-[inset_0_0_0_1px_var(--color-rose-200)]">
          <AlertTriangle className="size-4" /> {error}
        </div>
      )}

      <Card className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="max-w-2xl">
          <p className="flex items-center gap-1.5 text-sm text-ink-500">
            <Sparkles className="size-4 text-ink-400" /> Last 24 hours{data?.status === "ok" ? `, ${data.address}` : ""}
          </p>
          {loading && !data ? (
            <div className="mt-3 space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : (
            <p className="mt-2 font-display text-[19px] leading-snug font-medium text-ink-950">{data?.status === "ok" ? data.overview : "No summary yet."}</p>
          )}
        </div>
        <dl className="flex divide-x divide-ink-200 rounded-[12px] bg-paper py-3 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)]">
          {[
            { label: "Need a reply", value: counts.reply },
            { label: "Important", value: counts.high },
            { label: "Suspicious", value: counts.suspicious },
          ].map((x) => (
            <div key={x.label} className="px-5 text-center">
              <dt className="sr-only">{x.label}</dt>
              <dd className={cn("font-display text-[26px] leading-none font-semibold tabular-nums", x.label === "Suspicious" && x.value > 0 ? "text-rose-700" : "text-ink-950")}>{x.value}</dd>
              <p className="mt-1.5 text-xs text-ink-500">{x.label}</p>
            </div>
          ))}
        </dl>
      </Card>

      <Segmented label="Filter" options={FILTERS.map((f) => ({ value: f.id, label: f.label }))} value={filter} onChange={setFilter} />

      <div className={cn("grid gap-5", replyFor && "xl:grid-cols-[1fr_420px]")}>
        <Card>
          {loading && !data ? (
            <SkeletonRows rows={5} />
          ) : shown.length === 0 ? (
            <EmptyState icon={<Inbox className="size-5" />} title="Nothing here" body="No emails match this filter." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {shown.map((m, i) => (
                <li key={m.id} className={cn("animate-fade-up px-5 py-4 transition-colors hover:bg-ink-50/70", replyFor?.id === m.id && "bg-ink-50")} style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="flex items-start gap-3">
                    <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold", m.category === "suspicious" ? "bg-rose-100 text-rose-700" : "bg-ink-100 text-ink-700")}>
                      {m.from.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink-900">{m.from.name}</p>
                        <span className="truncate text-xs text-ink-400">{m.from.email}</span>
                        <span className="ml-auto text-xs text-ink-400">{timeAgo(m.receivedAt)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-medium text-ink-800">{m.subject}</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-600">{m.summary}</p>
                      {m.warning && (
                        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-rose-50 p-2 text-xs text-rose-800 ring-1 ring-rose-200">
                          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /> {m.warning}
                        </p>
                      )}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Badge tone={CATEGORY[m.category].tone}>{m.category === "meeting" && <CalendarDays className="size-3" />}{CATEGORY[m.category].label}</Badge>
                        {m.priority === "high" && <Badge tone="amber">Important</Badge>}
                        {m.needsReply && (
                          <Badge tone="violet">
                            <MailQuestion className="size-3" /> Waiting for you
                          </Badge>
                        )}
                        {m.category !== "suspicious" && (
                          <Button size="sm" variant={m.needsReply ? "primary" : "secondary"} className="ml-auto" onClick={() => setReplyFor(m)}>
                            <Sparkles className="size-3.5" /> Smart reply
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {replyFor && <ReplyPanel item={replyFor} onClose={() => setReplyFor(null)} />}
      </div>
    </div>
  );
}

function ReplyPanel({ item, onClose }: { item: Item; onClose: () => void }) {
  const router = useRouter();
  const [tone, setTone] = useState<"formal" | "neutral" | "friendly">("neutral");
  const [language, setLanguage] = useState("en");
  const [data, setData] = useState<{ message: { text: string }; replies: { label: string; body: string }[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api<typeof data>(`/api/inbox/${encodeURIComponent(item.id)}/replies`, { body: { tone, language } })
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't suggest replies"))
      .finally(() => setLoading(false));
  }, [item.id, tone, language]);

  const use = async (i: number) => {
    if (!data) return;
    setCreating(i);
    try {
      const { draftId } = await api<{ draftId: string }>(`/api/inbox/${encodeURIComponent(item.id)}/reply-draft`, { body: { body: data.replies[i]!.body, tone } });
      router.push(`/app/drafts/${draftId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't create the draft");
      setCreating(null);
    }
  };

  return (
    <Card className="animate-fade-up self-start xl:sticky xl:top-24">
      <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4">
        <div className="min-w-0">
          <p className="text-sm text-ink-500">Smart reply</p>
          <p className="truncate font-semibold text-ink-900">{item.subject}</p>
          <p className="text-xs text-ink-500">to {item.from.name}</p>
        </div>
        <button onClick={onClose} className="rounded-[8px] p-1 text-ink-400 hover:bg-ink-100" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      <div className="space-y-4 p-5">
        {data && <p className="well max-h-32 overflow-auto rounded-[10px] p-3 text-xs leading-relaxed whitespace-pre-wrap text-ink-600">{data.message.text}</p>}
        <div className="flex flex-wrap gap-2">
          <Segmented
            size="sm"
            label="Reply tone"
            options={[
              { value: "formal", label: "Formal" },
              { value: "neutral", label: "Neutral" },
              { value: "friendly", label: "Friendly" },
            ]}
            value={tone}
            onChange={setTone}
          />
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="ml-auto h-8 well rounded-[8px] px-2 text-xs" aria-label="Reply language">
            <option value="en">English</option>
            <option value="ta">Tamil</option>
            <option value="hi">Hindi</option>
            <option value="es">Spanish</option>
          </select>
        </div>
        {error && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{error}</p>}
        {loading ? (
          <div className="space-y-3" role="status" aria-label="Writing replies">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 rounded-[12px] bg-paper p-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {data?.replies.map((r, i) => (
              <div key={i} className="rounded-[12px] bg-paper p-3 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)]">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="gray">{r.label}</Badge>
                  <Button size="sm" onClick={() => void use(i)} loading={creating === i} disabled={creating !== null}>
                    Use this
                  </Button>
                </div>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-ink-700">{r.body}</p>
              </div>
            ))}
            <p className="text-xs text-ink-500">The reply opens as a draft. Fact-Lock checks it against the email you're answering before you can send.</p>
          </div>
        )}
      </div>
    </Card>
  );
}
