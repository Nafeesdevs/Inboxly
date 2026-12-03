import { addDays, formatLongDate, ymdToIso, zonedToday } from "@inboxly/shared";
import { DAY_WORDS, type PlanOutput } from "@inboxly/llm";

/**
 * Deterministic ambiguity rules applied on top of the Planner.
 * A strong model usually catches these itself; these rules guarantee it,
 * because a wrong date or a wrong file excerpt in an email is worse than one extra question.
 */
export function enforceAmbiguities(opts: {
  command: string;
  detectedLanguage: string;
  plan: PlanOutput;
  answers: Record<string, string>;
  nowIso: string;
  timezone: string;
  hasUploads: boolean;
}): PlanOutput["ambiguities"] {
  const out = [...opts.plan.ambiguities];
  const has = (field: string) => out.some((a) => a.field === field) || opts.answers[field] !== undefined;
  const lower = opts.command.toLowerCase();
  const today = zonedToday(opts.nowIso, opts.timezone);

  // Hindi "kal" / "parso" — yesterday OR tomorrow
  if (!has("date")) {
    for (const d of DAY_WORDS) {
      if (!d.ambiguous) continue;
      const re = /[^\x00-\x7F]/.test(d.word) ? new RegExp(d.word) : new RegExp(`(^|[^\\p{L}])${d.word}($|[^\\p{L}])`, "iu");
      // "kal" only matters when the command is Hindi/Hinglish (in Tamil "kal" = stone)
      if (re.test(lower) && (opts.detectedLanguage.startsWith("hi") || /[ऀ-ॿ]/.test(d.word))) {
        out.push({
          field: "date",
          question: `${d.ambiguous.reason} Which day do you mean?`,
          options: d.ambiguous.options.map((o) => `${o.label} (${formatLongDate(ymdToIso(addDays(today, o.offset)))})`),
        });
        break;
      }
    }
  }

  // "10 lines" with a file but no clear first-vs-summary signal
  if (opts.hasUploads && opts.plan.fileInstruction.mode === "ambiguous" && !has("fileInstruction")) {
    const n = opts.plan.fileInstruction.n ?? 10;
    out.push({
      field: "fileInstruction",
      question: `Do you want the first ${n} lines of the file exactly, or a ${n}-line summary?`,
      options: [`First ${n} lines`, `Summary in ${n} lines`],
    });
  }

  // No recipient at all
  if ((opts.plan.action === "send_email" || opts.plan.action === "schedule_email") && !opts.plan.recipientMentions.length && !has("recipients")) {
    out.push({ field: "recipients", question: "Who should I send this to?", options: [] });
  }

  // A scheduled time in the past
  if (opts.plan.sendAtIso && new Date(opts.plan.sendAtIso) < new Date(opts.nowIso) && !has("sendAt")) {
    out.push({ field: "sendAt", question: "That send time is already in the past. Send now instead?", options: ["Send after I approve", "Pick another time"] });
  }

  return out;
}
