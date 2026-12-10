"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleHelp,
  FileText,
  Globe2,
  Info,
  Mail,
  Paperclip,
  PencilLine,
  RefreshCw,
  MessageSquareQuote,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UserCheck,
  UserRoundSearch,
  XCircle,
} from "@/components/icons";
import type { DraftView, ClaimView } from "@/lib/views";
import { api, ApiError } from "@/lib/client";
import { formatDateTime, languageLabel, STATE_LABELS } from "@/lib/format";
import { Badge, Button, Card, cn, Input, Segmented, Skeleton, Switch, Textarea } from "./ui";

type View = DraftView & { undoUntil?: string };

const IN_FLIGHT = ["APPROVED", "QUEUED", "RETRYING"];
const SOURCE_LABEL: Record<string, string> = {
  command: "What you typed",
  upload: "Your file",
  thread: "Earlier email",
  contact: "Your contacts",
  style: "Your style",
  none: "No source",
};

export function DraftReview({ initial, onChange }: { initial: View; onChange?: (d: View) => void }) {
  const [draft, setDraft] = useState<View>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.bodyText);
  const [acks, setAcks] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());

  const update = useCallback(
    (d: View) => {
      setDraft((prev) => ({ ...d, undoUntil: d.undoUntil ?? (d.outbox?.status === "pending" ? prev.undoUntil : undefined) }));
      setSubject(d.subject);
      setBody(d.bodyText);
      onChange?.(d);
    },
    [onChange],
  );

  useEffect(() => setDraft(initial), [initial]);

  // Poll while the email is queued/sending so the UI flips to "Sent" or "Failed" by itself.
  useEffect(() => {
    if (!IN_FLIGHT.includes(draft.state)) return;
    const t = setInterval(() => {
      api<View>(`/api/drafts/${draft.id}`)
        .then((d) => update(d))
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(t);
  }, [draft.id, draft.state, update]);

  useEffect(() => {
    if (!draft.undoUntil && !(draft.outbox?.status === "pending")) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [draft.undoUntil, draft.outbox?.status]);

  const run = async (label: string, fn: () => Promise<View>) => {
    setBusy(label);
    setError(null);
    try {
      update(await fn());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const state = STATE_LABELS[draft.state] ?? { label: draft.state, tone: "gray" as const };
  const unresolved = draft.claims.filter((c) => !c.verified && c.userDecision !== "approved");
  const confirms = draft.firewall?.findings.filter((f) => f.severity === "confirm") ?? [];
  const blocks = draft.firewall?.findings.filter((f) => f.severity === "block") ?? [];
  const allAcked = confirms.every((c) => acks.has(c.rule));
  const canApprove = draft.state === "READY_FOR_REVIEW" && !!draft.firewall?.passed && allAcked && !editing;
  const scheduledFor = draft.sendAt && new Date(draft.sendAt).getTime() > Date.now() + 15_000 ? draft.sendAt : null;

  const pendingSendAt = draft.outbox?.status === "pending" ? new Date(draft.undoUntil ?? draft.outbox.sendAt).getTime() : 0;
  const secondsLeft = Math.max(0, Math.ceil((pendingSendAt - now) / 1000));

  return (
    <Card className="overflow-hidden">
      {/* ── header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-ink-50/50 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={state.tone}>{state.label}</Badge>
          {draft.command?.detectedLanguage && (
            <span className="flex items-center gap-1.5 text-xs text-ink-500">
              <Globe2 className="size-3.5" />
              Typed in {languageLabel(draft.command.detectedLanguage)}, written in {languageLabel(draft.outputLanguage)}
            </span>
          )}
        </div>
        {draft.state === "READY_FOR_REVIEW" && (
          <div className="flex items-center gap-1">
            {!draft.isReply && (
              <Button size="sm" variant="ghost" onClick={() => run("regen", () => api(`/api/drafts/${draft.id}/regenerate`, { body: {} }))} loading={busy === "regen"}>
                <RefreshCw className="size-3.5" /> Regenerate
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => run("cancel", () => api(`/api/drafts/${draft.id}`, { method: "DELETE" }))} loading={busy === "cancel"}>
              <Trash2 className="size-3.5" /> Discard
            </Button>
          </div>
        )}
      </div>

      {draft.isReply && draft.threadContext ? (
        <details className="group border-b border-ink-100 px-5 py-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-ink-700">
            <MessageSquareQuote className="size-4 text-ink-400" /> Replying to: {draft.threadContext.split("\n").find((l) => l.startsWith("Subject:"))?.slice(9) ?? "email"}
            <span className="text-xs font-normal text-ink-400 group-open:hidden">(show)</span>
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-ink-50 p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-ink-600">{draft.threadContext}</pre>
        </details>
      ) : draft.command ? (
        <div className="border-b border-ink-100 px-5 py-3">
          <p className="text-xs text-ink-400">You said</p>
          <p className="mt-0.5 text-sm font-medium text-ink-900">“{draft.command.rawText}”</p>
        </div>
      ) : null}

      {draft.state === "READY_FOR_REVIEW" && draft.bodyText && (
        <ToneControl
          tone={draft.tone}
          length={draft.length}
          busy={busy === "tone"}
          onChange={(tone, length) => run("tone", () => api(`/api/drafts/${draft.id}/rewrite`, { body: { tone, length } }))}
        />
      )}

      {error && (
        <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
        </div>
      )}

      {draft.state === "NEEDS_CLARIFICATION" && (
        <Clarifications draft={draft} busy={busy === "clarify"} onSubmit={(answers) => run("clarify", () => api(`/api/drafts/${draft.id}/clarify`, { body: { answers } }))} />
      )}

      {draft.state !== "NEEDS_CLARIFICATION" && draft.bodyText && (
        <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
          {/* ── email ── */}
          <div className="border-b border-ink-100 p-5 lg:border-r lg:border-b-0">
            <Recipients draft={draft} />
            {editing ? (
              <div className="mt-4 space-y-3">
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject" />
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={14} aria-label="Email body" />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    loading={busy === "save"}
                    onClick={() =>
                      run("save", async () => {
                        const d = await api<View>(`/api/drafts/${draft.id}`, { method: "PATCH", body: { subject, body } });
                        setEditing(false);
                        return d;
                      })
                    }
                  >
                    <Check className="size-3.5" /> Save & re-check
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => (setEditing(false), setSubject(draft.subject), setBody(draft.bodyText))}>
                    Cancel
                  </Button>
                </div>
                <p className="text-xs text-ink-500">Your own words count as a trusted source. Fact-Lock and the firewall run again when you save.</p>
              </div>
            ) : (
              <>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-[15px] font-semibold text-ink-950">{draft.subject}</p>
                  {draft.state === "READY_FOR_REVIEW" && (
                    <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                      <PencilLine className="size-3.5" /> Edit
                    </Button>
                  )}
                </div>
                <HighlightedBody body={draft.bodyText} claims={draft.claims} />
              </>
            )}
            {draft.attachments.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {draft.attachments.map((a) => (
                  <span key={a.uploadId} className="flex items-center gap-1.5 rounded-lg bg-ink-50 px-2.5 py-1.5 text-xs text-ink-700 ring-1 ring-ink-200">
                    <Paperclip className="size-3.5" /> {a.filename}, {(a.sizeBytes / 1024).toFixed(0)} KB
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* ── checks ── */}
          <div className="space-y-5 bg-ink-50/30 p-5">
            <FactLockPanel
              draft={draft}
              busy={busy}
              onDecide={(claim, decision) => run(`claim:${claim.id}`, () => api(`/api/drafts/${draft.id}/claims/${claim.id}`, { body: { decision } }))}
            />
            {draft.firewall && <FirewallPanel draft={draft} acks={acks} setAcks={setAcks} />}
          </div>
        </div>
      )}

      {/* ── footer ── */}
      {draft.state === "READY_FOR_REVIEW" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-5 py-4">
          <p className="text-sm text-ink-500">
            {blocks.length > 0
              ? `${blocks.length} issue${blocks.length > 1 ? "s" : ""} must be fixed before sending.`
              : unresolved.length > 0
                ? "Resolve the highlighted statements first."
                : !allAcked
                  ? "Tick the confirmations to continue."
                  : draft.followUpDays
                    ? `I'll remind you if there's no reply in ${draft.followUpDays} days.`
                    : "Everything checks out."}
          </p>
          <Button
            size="lg"
            className="w-full sm:w-auto"
            disabled={!canApprove}
            loading={busy === "approve"}
            onClick={() => run("approve", () => api(`/api/drafts/${draft.id}/approve`, { body: { acknowledgedRules: [...acks] } }))}
          >
            {scheduledFor ? (
              <>
                <CalendarClock className="size-4" /> Schedule for {formatDateTime(scheduledFor)}
              </>
            ) : (
              <>
                <Mail className="size-4" /> Approve & send
              </>
            )}
          </Button>
        </div>
      )}

      {IN_FLIGHT.includes(draft.state) && draft.outbox?.status === "pending" && (
        <div className="border-t border-ink-100 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-ink-900">
              <CalendarClock className="size-4 text-ink-500" />
              {secondsLeft > 60 ? `Scheduled for ${formatDateTime(draft.outbox.sendAt)}` : secondsLeft > 0 ? `Sending in ${secondsLeft}s…` : "Sending…"}
            </p>
            <Button variant="secondary" loading={busy === "undo"} onClick={() => run("undo", () => api(`/api/drafts/${draft.id}/undo`, { body: {} }))}>
              <Undo2 className="size-4" /> {secondsLeft > 60 ? "Cancel" : "Undo"}
            </Button>
          </div>
          {secondsLeft > 0 && secondsLeft <= 60 && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-ink-100">
              <div
                key={pendingSendAt}
                className="h-full origin-left bg-ink-900"
                style={{ animation: `progress-shrink ${secondsLeft}s linear forwards` }}
              />
            </div>
          )}
        </div>
      )}

      {draft.state === "SENT" && (
        <div className="flex items-center gap-3 border-t border-emerald-100 bg-emerald-50/60 px-5 py-4 text-sm text-emerald-900">
          <CheckCircle2 className="size-5 text-emerald-600" />
          <div>
            <p className="font-medium">
              Sent{draft.sentAt ? ` ${formatDateTime(draft.sentAt)}` : ""}
              {draft.mailbox?.provider === "demo" ? " (sandbox, not really delivered)" : ""}
            </p>
            <p className="text-emerald-700">Inboxly compares this with its original draft to learn your style.</p>
          </div>
        </div>
      )}

      {(draft.state === "FAILED" || draft.state === "DEAD") && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rose-100 bg-rose-50/60 px-5 py-4 text-sm text-rose-900">
          <p className="flex items-center gap-2">
            <XCircle className="size-5 text-rose-600" /> {draft.outbox?.lastError ?? "This email was not sent."}
          </p>
          <Button size="sm" variant="secondary" onClick={() => run("regen", () => api(`/api/drafts/${draft.id}/regenerate`, { body: {} }))} loading={busy === "regen"}>
            <RefreshCw className="size-3.5" /> Review again
          </Button>
        </div>
      )}
    </Card>
  );
}

function Recipients({ draft }: { draft: View }) {
  const all = [...draft.to.map((r) => ({ ...r, kind: "To" })), ...draft.cc.map((r) => ({ ...r, kind: "Cc" }))];
  if (!all.length) return <p className="text-sm text-rose-600">No recipient yet.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {all.map((r) => (
        <span
          key={`${r.kind}-${r.email}`}
          title={r.resolvedBy === "contact_fuzzy" ? "Matched by a similar name. Check it's the right person." : r.resolvedBy === "typed_by_user" ? "Address you typed" : "From your contacts"}
          className={cn(
            "flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-[8px] py-1 pr-2.5 pl-1 text-xs",
            r.resolvedBy === "contact_fuzzy" ? "bg-amber-50 shadow-[inset_0_0_0_1px_var(--color-amber-200)]" : "key-paper",
          )}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-[6px] bg-ink-900 text-[11px] font-semibold text-white">{r.name.slice(0, 1).toUpperCase()}</span>
          <span className="text-ink-400">{r.kind}</span>
          <span className="font-medium whitespace-nowrap text-ink-900">{r.name}</span>
          <span className="break-all text-ink-500">&lt;{r.email}&gt;</span>
          {r.resolvedBy === "contact_fuzzy" ? <UserRoundSearch className="size-3.5 text-amber-600" /> : <UserCheck className="size-3.5 text-emerald-600" />}
        </span>
      ))}
    </div>
  );
}

function HighlightedBody({ body, claims }: { body: string; claims: ClaimView[] }) {
  const segments = useMemo(() => {
    const ranges: { start: number; end: number; claim: ClaimView }[] = [];
    for (const c of claims) {
      const start = body.indexOf(c.text);
      if (start < 0) continue;
      const end = start + c.text.length;
      if (ranges.some((r) => start < r.end && end > r.start)) continue;
      ranges.push({ start, end, claim: c });
    }
    ranges.sort((a, b) => a.start - b.start);
    const out: { text: string; claim?: ClaimView }[] = [];
    let i = 0;
    for (const r of ranges) {
      if (r.start > i) out.push({ text: body.slice(i, r.start) });
      out.push({ text: body.slice(r.start, r.end), claim: r.claim });
      i = r.end;
    }
    if (i < body.length) out.push({ text: body.slice(i) });
    return out;
  }, [body, claims]);

  return (
    <div className="mt-3 text-[15px] leading-7 whitespace-pre-wrap text-ink-800">
      {segments.map((s, i) =>
        s.claim ? (
          <span
            key={i}
            className={s.claim.verified ? "claim-ok" : s.claim.userDecision === "approved" ? "claim-kept" : "claim-bad"}
            title={s.claim.verified ? `${SOURCE_LABEL[s.claim.sourceType] ?? "Source"}: ${s.claim.sourceExcerpt ?? ""}` : "Not backed by anything you said"}
          >
            {s.text}
          </span>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </div>
  );
}

function FactLockPanel({ draft, busy, onDecide }: { draft: View; busy: string | null; onDecide: (c: ClaimView, d: "approved" | "removed") => void }) {
  const verified = draft.claims.filter((c) => c.verified);
  const flagged = draft.claims.filter((c) => !c.verified);
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          <BadgeCheck className="size-4 text-emerald-600" /> Fact-Lock
        </h4>
        <span className="text-xs text-ink-500">
          {verified.length} verified, {flagged.filter((c) => c.userDecision !== "approved").length} flagged
        </span>
      </div>
      {draft.claims.length === 0 && <p className="text-xs text-ink-500">No dates, amounts, names or promises to check.</p>}
      <ul className="space-y-2">
        {flagged.map((c) => (
          <li key={c.id} className={cn("rounded-xl p-3 text-xs ring-1", c.userDecision === "approved" ? "bg-amber-50 ring-amber-200" : "bg-rose-50 ring-rose-200")}>
            <p className="font-medium text-ink-900">“{c.text}”</p>
            <p className={cn("mt-1", c.userDecision === "approved" ? "text-amber-800" : "text-rose-700")}>
              {c.userDecision === "approved" ? "You chose to keep this." : "The AI added this. You never said it."}
            </p>
            {c.userDecision !== "approved" && draft.state === "READY_FOR_REVIEW" && (
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" variant="secondary" loading={busy === `claim:${c.id}`} onClick={() => onDecide(c, "approved")}>
                  Keep it
                </Button>
                <Button size="sm" variant="danger" loading={busy === `claim:${c.id}`} onClick={() => onDecide(c, "removed")}>
                  Remove
                </Button>
              </div>
            )}
          </li>
        ))}
        {verified.map((c) => (
          <li key={c.id} className="flex gap-2 rounded-xl bg-white p-2.5 text-xs ring-1 ring-ink-200">
            <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <p className="font-medium text-ink-900">{c.text}</p>
              <p className="truncate text-ink-500" title={c.sourceExcerpt ?? ""}>
                {SOURCE_LABEL[c.sourceType] ?? "Source"}: {c.sourceExcerpt}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FirewallPanel({ draft, acks, setAcks }: { draft: View; acks: Set<string>; setAcks: (s: Set<string>) => void }) {
  const fw = draft.firewall!;
  const br = fw.blastRadius;
  const toggle = (rule: string) => {
    const next = new Set(acks);
    if (next.has(rule)) next.delete(rule);
    else next.add(rule);
    setAcks(next);
  };
  return (
    <section>
      <h4 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-ink-900">
        {fw.passed ? <ShieldCheck className="size-4 text-emerald-600" /> : <ShieldAlert className="size-4 text-rose-600" />} Send Firewall
      </h4>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <Metric label="Recipients" value={br.recipientCount} />
        <Metric label="Outside domains" value={br.externalDomains.length} warn={br.externalDomains.length > 0} detail={br.externalDomains.join(", ")} />
        <Metric label="Attachments" value={br.attachmentCount} />
        <Metric label="Sensitive items" value={br.sensitiveItems.length} warn={br.sensitiveItems.length > 0} detail={br.sensitiveItems.join(", ")} />
      </div>
      <ul className="mt-3 space-y-2">
        {fw.findings.map((f) => (
          <li
            key={f.rule + f.message}
            className={cn(
              "flex gap-2 rounded-xl p-2.5 text-xs ring-1",
              f.severity === "block" ? "bg-rose-50 text-rose-900 ring-rose-200" : f.severity === "confirm" ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-white text-ink-600 ring-ink-200",
            )}
          >
            {f.severity === "block" ? (
              <XCircle className="mt-0.5 size-3.5 shrink-0 text-rose-600" />
            ) : f.severity === "confirm" ? (
              <CircleHelp className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            ) : (
              <Info className="mt-0.5 size-3.5 shrink-0 text-ink-400" />
            )}
            <div className="flex-1">
              <p>{f.message}</p>
              {f.severity === "confirm" && draft.state === "READY_FOR_REVIEW" && (
                <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={acks.has(f.rule)} onChange={() => toggle(f.rule)} className="accent-ink-900" /> I confirm
                </label>
              )}
            </div>
          </li>
        ))}
        {fw.findings.length === 0 && (
          <li className="flex gap-2 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-800 ring-1 ring-emerald-200">
            <ShieldCheck className="size-3.5" /> All checks passed.
          </li>
        )}
      </ul>
    </section>
  );
}

function Metric({ label, value, warn, detail }: { label: string; value: number; warn?: boolean; detail?: string }) {
  return (
    <div className={cn("rounded-xl p-2.5 ring-1", warn ? "bg-amber-50 ring-amber-200" : "bg-white ring-ink-200")} title={detail}>
      <p className="text-ink-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-ink-900">{value}</p>
    </div>
  );
}

function Clarifications({ draft, busy, onSubmit }: { draft: View; busy: boolean; onSubmit: (a: Record<string, string>) => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const missing = draft.questions.filter((q) => !answers[q.field]?.trim());
  return (
    <div className="space-y-5 p-5">
      <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
        <CircleHelp className="mt-0.5 size-4 shrink-0" />
        <p>A wrong guess in an email is worse than one quick question. Please confirm:</p>
      </div>
      {draft.questions.map((q) => (
        <div key={q.field}>
          <p className="text-sm font-medium text-ink-900">{q.question}</p>
          {q.options.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {q.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setAnswers((a) => ({ ...a, [q.field]: o }))}
                  className={cn(
                    "rounded-[10px] px-3 py-2 text-sm transition-[box-shadow,background-color]",
                    answers[q.field] === o ? "key-ink" : "key-paper text-ink-800",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          ) : (
            <Input
              className="mt-2 max-w-md"
              placeholder={q.field.startsWith("recipient") ? "name@company.com" : "Your answer"}
              value={answers[q.field] ?? ""}
              onChange={(e) => setAnswers((a) => ({ ...a, [q.field]: e.target.value }))}
            />
          )}
        </div>
      ))}
      <Button onClick={() => onSubmit(answers)} disabled={missing.length > 0} loading={busy}>
        <FileText className="size-4" /> Continue drafting
      </Button>
    </div>
  );
}

const TONES = [
  { id: "formal", label: "Formal" },
  { id: "neutral", label: "Neutral" },
  { id: "friendly", label: "Friendly" },
] as const;

/** Tone control: rewrites the draft (keeping every fact), then Fact-Lock + firewall re-run. */
function ToneControl({ tone, length, busy, onChange }: { tone: string; length: string; busy: boolean; onChange: (tone: string, length: string) => void }) {
  const currentTone = tone === "casual" ? "friendly" : TONES.some((t) => t.id === tone) ? tone : "neutral";
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ink-100 bg-white px-5 py-3">
      <span className="flex items-center gap-1.5 text-sm text-ink-500">
        <SlidersHorizontal className="size-4 text-ink-400" /> Tone
      </span>
      <Segmented
        label="Tone"
        options={TONES.map((t) => ({ value: t.id as string, label: t.label }))}
        value={currentTone}
        onChange={(v) => !busy && v !== currentTone && onChange(v, length)}
      />
      <label className="flex items-center gap-2.5 text-sm text-ink-700">
        <Switch checked={length === "short"} disabled={busy} label="Keep it short" onChange={() => onChange(currentTone, length === "short" ? "normal" : "short")} />
        Keep it short
      </label>
      {busy && (
        <span className="flex items-center gap-2 text-[13px] text-ink-500" role="status">
          <Skeleton className="h-2 w-16" /> Rewriting and re-checking the facts
        </span>
      )}
    </div>
  );
}
