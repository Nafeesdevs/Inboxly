import { looksLikeInjection, type ClaimSource, type LlmTasks, type PlanOutput } from "@inboxly/llm";
import { formatLongDate } from "@inboxly/shared";
import { contentTokens } from "./verify";
import { verifyClaims, type VerifiedClaim } from "./verify";

export function buildSources(opts: {
  command: string;
  clarificationAnswers: Record<string, string>;
  plan: PlanOutput;
  /** raw extracted file lines — NOT the Reader's summary, which is model output and can't be its own evidence */
  uploads: { id: string; filename: string; lines: string[] }[];
  recipientNames: string[];
  signature: string | null;
  userEdits: string[];
  /** the email being replied to, if any */
  threadContext?: string | null;
}): ClaimSource[] {
  // A Planner point that copies an injected file line is not evidence of anything the user wanted.
  const injected = opts.uploads.flatMap((u) => u.lines.filter((l) => looksLikeInjection(l))).map((l) => new Set(contentTokens(l)));
  const tainted = (point: string) => {
    const t = contentTokens(point);
    return t.length > 0 && injected.some((inj) => t.filter((x) => inj.has(x)).length / t.length >= 0.5);
  };
  const sources: ClaimSource[] = [
    {
      id: "command",
      type: "command",
      label: "What you typed",
      text: [opts.command, ...Object.values(opts.clarificationAnswers)].join("\n"),
    },
    {
      id: "plan",
      type: "plan",
      label: "Your request, understood",
      text: [
        opts.plan.subjectHint,
        ...opts.plan.bodyPoints.filter((p) => !tainted(p)),
        opts.plan.dateIso ? `Date: ${opts.plan.dateIso} (${formatLongDate(opts.plan.dateIso)})` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
  for (const u of opts.uploads) {
    // Lines that look like instructions to an AI are never evidence for a claim.
    const clean = u.lines.filter((l) => l.trim() && !looksLikeInjection(l));
    sources.push({ id: `upload:${u.id}`, type: "upload", label: u.filename, text: clean.join("\n") });
  }
  if (opts.recipientNames.length || opts.signature) {
    sources.push({ id: "contacts", type: "contact", label: "Recipients & signature", text: [...opts.recipientNames, opts.signature ?? ""].join("\n") });
  }
  if (opts.threadContext) {
    const clean = opts.threadContext.split("\n").filter((l) => l.trim() && !looksLikeInjection(l));
    sources.push({ id: "thread", type: "thread", label: "Email you're replying to", text: clean.join("\n") });
  }
  if (opts.userEdits.length) {
    sources.push({ id: "user_edit", type: "command", label: "Your edits", text: opts.userEdits.join("\n") });
  }
  return sources;
}

export async function runFactLock(opts: {
  llm: LlmTasks;
  subject: string;
  body: string;
  sources: ClaimSource[];
  plan: PlanOutput;
  recipientNames: string[];
  senderName: string;
  signature: string | null;
  nowIso: string;
  timezone: string;
}): Promise<VerifiedClaim[]> {
  const extracted = await opts.llm.extractClaims({
    subject: opts.subject,
    body: opts.body,
    sources: opts.sources,
    nowIso: opts.nowIso,
    timezone: opts.timezone,
  });
  return verifyClaims(extracted.claims, opts.sources, {
    plan: opts.plan,
    recipientNames: opts.recipientNames,
    senderName: opts.senderName,
    signature: opts.signature,
  });
}
