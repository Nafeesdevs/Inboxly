import { BadgeCheck, Brain, Globe2, Send, ShieldCheck } from "@/components/icons";
import { getInsights } from "@inboxly/core";
import { StyleRuleToggle } from "@/components/style-rule-toggle";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui";
import { languageLabel } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Insights" };

export default async function InsightsPage() {
  const user = await requireUser();
  const data = await getInsights(user.id);
  const weeks = data.weeklyEditRate;
  const first = weeks[0]?.avgEdit;
  const last = weeks.at(-1)?.avgEdit;

  return (
    <div className="space-y-6">
      <PageHeader title="Insights" subtitle="How much Inboxly's drafts need fixing, and what it has learned from your edits." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Emails sent" value={data.totals.sent} icon={<Send className="size-4" />} />
        <Stat
          label="Edit rate (latest week)"
          value={last !== undefined ? `${last}%` : "—"}
          hint={first !== undefined && last !== undefined && weeks.length > 1 ? `was ${first}% in week 1` : "of words changed per draft"}
          icon={<Brain className="size-4" />}
        />
        <Stat label="Invented facts caught" value={data.totals.unsupportedClaimsCaught} hint="by Fact-Lock" icon={<BadgeCheck className="size-4" />} />
        <Stat label="Drafts stopped" value={data.totals.draftsBlockedByFirewall} hint="by the Send Firewall" icon={<ShieldCheck className="size-4" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Editing tax over time" subtitle="Average % of words you changed in each draft, per week. Lower is better." icon={<Brain className="size-4" />} />
          <div className="p-5">{weeks.length ? <EditRateChart data={weeks} /> : <p className="py-10 text-center text-sm text-ink-500">Send a few emails to see your trend.</p>}</div>
        </Card>

        <Card>
          <CardHeader title="Languages you typed in" icon={<Globe2 className="size-4" />} />
          <ul className="space-y-3 p-5">
            {data.languages.length === 0 && <li className="text-sm text-ink-500">No commands yet.</li>}
            {data.languages.map((l) => {
              const total = data.languages.reduce((s, x) => s + x.count, 0);
              const pct = Math.round((l.count / total) * 100);
              return (
                <li key={l.language}>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-ink-800">{languageLabel(l.language)}</span>
                    <span className="text-ink-500">{l.count}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
                    <div className="h-full rounded-full bg-ink-800" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="What Inboxly learned from your edits"
          subtitle="A rule appears only after you make the same change at least twice. Turn off anything you don't want."
          icon={<Brain className="size-4" />}
        />
        {data.styleRules.length === 0 ? (
          <EmptyState icon={<Brain className="size-5" />} title="Nothing learned yet" body="Edit a few drafts before sending, for example remove a phrase you never use — and Inboxly will pick it up." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {data.styleRules.map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-5 py-3">
                <div className="flex-1">
                  <p className="text-sm font-medium text-ink-900">{r.ruleText}</p>
                  <p className="text-xs text-ink-500">
                    Seen {r.evidenceCount} times, {Math.round(r.confidence * 100)}% confident
                  </p>
                </div>
                <Badge tone="gray">{r.kind.replace("_", " ")}</Badge>
                <StyleRuleToggle id={r.id} active={r.active} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function EditRateChart({ data }: { data: { week: string; avgEdit: number; emails: number }[] }) {
  const W = 600;
  const H = 220;
  const pad = { l: 36, r: 12, t: 12, b: 28 };
  const max = Math.max(40, ...data.map((d) => d.avgEdit));
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Weekly average edit rate">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={pad.l} x2={W - pad.r} y1={y(max * f)} y2={y(max * f)} stroke="#e5e3ef" />
          <text x={pad.l - 6} y={y(max * f) + 4} textAnchor="end" fontSize="10" fill="#8e89a8">
            {Math.round(max * f)}%
          </text>
        </g>
      ))}
      {data.map((d, i) => {
        const x = pad.l + i * bw + bw * 0.2;
        return (
          <g key={d.week}>
            <rect x={x} y={y(d.avgEdit)} width={bw * 0.6} height={H - pad.b - y(d.avgEdit)} rx="6" fill="#7c5cf8" opacity={0.35 + (0.65 * (i + 1)) / data.length}>
              <title>{`${d.week}: ${d.avgEdit}% over ${d.emails} emails`}</title>
            </rect>
            <text x={x + bw * 0.3} y={H - 10} textAnchor="middle" fontSize="10" fill="#8e89a8">
              {d.week.slice(5)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
