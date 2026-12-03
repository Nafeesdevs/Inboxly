import Link from "next/link";
import { Activity, CheckCircle2, Cpu, Database, Mail, PlugZap, Server, XCircle } from "@/components/icons";
import { getStatus } from "@inboxly/core";
import { auditLog, db, desc, eq } from "@inboxly/db";
import { Badge, buttonStyles, Card, CardHeader, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Status" };
export const dynamic = "force-dynamic";

export default async function StatusPage() {
  const user = await requireUser();
  const s = await getStatus(user.id);
  const activity = await db()
    .select({ id: auditLog.id, action: auditLog.action, actor: auditLog.actor, entityType: auditLog.entityType, createdAt: auditLog.createdAt })
    .from(auditLog)
    .where(eq(auditLog.userId, user.id))
    .orderBy(desc(auditLog.createdAt))
    .limit(15);

  const services = [
    { name: "Database", ok: s.services.database, icon: Database, detail: s.services.database ? "Connected" : "Unreachable" },
    { name: "Send queue", ok: s.services.queue, icon: Server, detail: s.services.queue ? "Redis connected" : "Redis unreachable, so sends are paused" },
    { name: "AI model", ok: true, icon: Cpu, detail: aiLabel(s.services.llm) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Status" subtitle="No silent failures. If something is wrong, it shows up here and in your notifications." />

      <Card className="divide-y divide-ink-100 md:flex md:divide-x md:divide-y-0">
        {services.map((svc) => (
          <div key={svc.name} className="flex flex-1 items-center gap-4 p-5">
            <div className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-ink-50 text-ink-600 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.08)]">
              <svc.icon className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-medium text-ink-900">
                {svc.name} {svc.ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-rose-600" />}
              </p>
              <p className="text-sm text-ink-500">{svc.detail}</p>
            </div>
          </div>
        ))}
      </Card>

      <Card>
        <CardHeader title="Mailboxes" icon={<Mail className="size-4" />} />
        <ul className="divide-y divide-ink-100">
          {s.mailboxes.length === 0 && (
            <li className="flex items-center justify-between px-5 py-4 text-sm text-ink-500">
              No mailbox connected.
              <Link href="/app/settings" className={buttonStyles({ size: "sm" })}>
                Connect
              </Link>
            </li>
          )}
          {s.mailboxes.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink-900">{m.address}</p>
                <p className="text-xs text-ink-500">
                  {m.provider === "google" ? "Gmail" : m.provider === "microsoft" ? "Outlook" : "Demo sandbox"} ·{" "}
                  {m.canReadInbox ? "send and read" : "send only"}, token{" "}
                  {m.tokenExpiresAt ? `valid until ${formatDateTime(m.tokenExpiresAt.toISOString(), user.timezone)}` : "—"}
                </p>
                {m.lastError && <p className="mt-1 text-xs text-rose-600">{m.lastError}</p>}
              </div>
              <Badge tone={m.status === "connected" ? "green" : m.status === "needs_reconnect" ? "red" : "gray"}>
                {m.status === "needs_reconnect" ? (
                  <>
                    <PlugZap className="size-3" /> Reconnect needed
                  </>
                ) : (
                  m.status
                )}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="Your outbox" icon={<Activity className="size-4" />} />
          <dl className="grid grid-cols-3 gap-4 p-5 text-center">
            {(["pending", "sent", "failed", "dead", "cancelled", "sending"] as const).map((k) => (
              <div key={k} className="rounded-xl bg-ink-50 p-3">
                <dt className="text-xs text-ink-500 capitalize">{k === "dead" ? "gave up" : k}</dt>
                <dd className="mt-1 text-xl font-semibold text-ink-900">{s.outbox[k] ?? 0}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardHeader title="Send queue (all users)" icon={<Server className="size-4" />} />
          {s.sendQueue ? (
            <dl className="grid grid-cols-2 gap-4 p-5 text-center">
              {Object.entries(s.sendQueue).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-ink-50 p-3">
                  <dt className="text-xs text-ink-500 capitalize">{k}</dt>
                  <dd className="mt-1 text-xl font-semibold text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="p-5 text-sm text-rose-600">Can't reach Redis. Approved emails will wait until it's back.</p>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent activity" subtitle="Everything Inboxly did on your behalf, newest first." icon={<Activity className="size-4" />} />
        {activity.length === 0 ? (
          <p className="p-5 text-sm text-ink-500">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {activity.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className={`size-2 shrink-0 rounded-full ${a.actor === "user" ? "bg-brand-500" : a.actor === "worker" ? "bg-emerald-500" : "bg-ink-300"}`} />
                <span className="font-medium text-ink-800">{a.action.replaceAll("_", " ").replaceAll(".", ": ")}</span>
                <span className="text-ink-400">{a.entityType}</span>
                <span className="ml-auto text-xs text-ink-400">{formatDateTime(a.createdAt.toISOString())}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/** Human name for the configured AI, e.g. "groq+gemini" → "Groq, with Gemini as backup". */
function aiLabel(name: string): string {
  const names: Record<string, string> = { mock: "Built-in offline writer", groq: "Groq", gemini: "Google Gemini", anthropic: "Anthropic Claude", openai_compat: "OpenAI-compatible API" };
  const [first, ...rest] = name.split("+").map((n) => names[n] ?? n);
  return rest.length ? `${first}, with ${rest.join(" then ")} as backup` : first!;
}
