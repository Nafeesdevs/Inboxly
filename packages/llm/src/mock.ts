import {
  addDays,
  formatLongDate,
  isoToYmd,
  nextWeekday,
  ymdToIso,
  zonedTimeToUtcIso,
  zonedToday,
  type Ymd,
} from "@inboxly/shared";
import {
  DAY_WORDS,
  FIRST_WORDS,
  INTENTS,
  LINE_WORDS,
  ROMANIZED_MARKERS,
  SCRIPT_RANGES,
  SUMMARY_WORDS,
  WEEKDAYS,
} from "./lexicon";
import type { ClaimsOutput, DraftOutput, InboxSummaryOutput, LanguageDetection, PlanOutput, ReaderResult, RewriteOutput, SmartRepliesOutput } from "./schemas";
import type { ClaimExtractionInput, DrafterInput, InboxSummaryInput, LlmTasks, PlannerInput, RewriteInput, SmartReplyInput } from "./types";

/**
 * Deterministic, rule-based implementation of every LLM task.
 * Used for: local dev without an API key, CI, and the offline eval baseline.
 * It is intentionally conservative — real quality comes from the Claude implementation.
 */

const tokenize = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}'@._-]+/gu) ?? [];

const hasWord = (text: string, word: string) => {
  if (/[^\x00-\x7F]/.test(word) && !/^[\p{Script=Latin}\s'-]+$/u.test(word)) return text.includes(word);
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, "iu").test(text);
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const NAME_STOPWORDS = new Set([
  "leave", "office", "mail", "email", "report", "meeting", "today", "tomorrow", "this", "that", "the", "a", "an",
  "file", "pdf", "it", "me", "him", "her", "them", "team", "everyone", "all", "sick", "fever", "late", "work",
  "naalaiku", "nalaiku", "inniku", "kal", "aaj", "idhu", "idhula", "isme", "status", "update", "summary",
  "thanks", "message", "letter", "home", "doctor", "hospital", "lines", "line", "reply", "my", "send", "please",
  // places & common words that take the same postposition as people ("office ku", "veetu ku", "kal ko")
  "veetu", "veedu", "college", "school", "class", "bank", "ghar", "kaam", "din", "subah", "shaam", "aagum", "varen", "poren",
]);

const ROLE_WORDS: Record<string, string> = {
  manager: "manager", boss: "boss", hr: "HR", "team lead": "team lead", lead: "team lead", sir: "sir", madam: "madam",
  teacher: "teacher", professor: "professor", principal: "principal", client: "client",
};

const OUTPUT_LANGUAGE_REQUESTS: { re: RegExp; code: string }[] = [
  { re: /\b(in|la|mein|en)\s+spanish\b|\bspanish\s+(la|mein|il)\b|\ben español\b/i, code: "es" },
  { re: /\b(in|la|mein)\s+french\b|\bfrench\s+(la|mein)\b|\ben français\b/i, code: "fr" },
  { re: /\b(in|la|mein)\s+german\b|\bgerman\s+(la|mein)\b|\bauf deutsch\b/i, code: "de" },
  { re: /\b(in|la)\s+tamil\b|\btamil\s+la\s+(ezhuthu|ezhudhu|eluthu|anuppu)/i, code: "ta" },
  { re: /\b(in)\s+hindi\b|\bhindi\s+(mein|me)\s+(likho|bhejo)/i, code: "hi" },
];

export class MockTasks implements LlmTasks {
  readonly name: string = "mock";

  async detectLanguage(text: string): Promise<LanguageDetection> {
    for (const s of SCRIPT_RANGES) {
      if (s.re.test(text)) {
        const latinWords = (text.match(/[A-Za-z]{3,}/g) ?? []).length;
        return { language: s.code, label: s.label, codeMixed: latinWords >= 2, confidence: 0.95 };
      }
    }
    const tokens = tokenize(text);
    let best: { code: string; label: string; codeMixed: boolean; hits: number } | null = null;
    for (const m of ROMANIZED_MARKERS) {
      const hits = tokens.filter((t) => m.words.includes(t)).length;
      const required = m.codeMixed ? 1 : 2;
      if (hits >= required && (!best || hits > best.hits)) best = { ...m, hits };
    }
    if (best) {
      return {
        language: best.code,
        label: best.label,
        codeMixed: best.codeMixed,
        confidence: Math.min(0.95, 0.55 + best.hits * 0.1),
      };
    }
    return { language: "en", label: "English", codeMixed: false, confidence: 0.8 };
  }

  async readDocument(input: { filename: string; text: string }): Promise<ReaderResult> {
    const lines = input.text.split(/\r?\n/);
    const suspicious: string[] = [];
    const facts: ReaderResult["keyFacts"] = [];

    lines.forEach((raw, idx) => {
      const line = raw.trim();
      if (!line) return;
      if (looksLikeInjection(line)) {
        suspicious.push(line.slice(0, 300));
        return; // never treated as a fact
      }
      const kv = line.match(/^([\p{L}][\p{L}\p{N} /&()-]{1,40})\s*[:\-–]\s*(.{1,200})$/u);
      if (kv && facts.length < 20) facts.push({ label: kv[1]!.trim(), value: kv[2]!.trim(), line: idx + 1 });
      else if (/(?<![a-z])(₹|rs\.?|inr|\$|usd|€)\s?\d|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(line) && facts.length < 20) {
        facts.push({ label: "Detail", value: line.slice(0, 200), line: idx + 1 });
      }
    });

    const clean = lines.map((l) => l.trim()).filter((l) => l && !looksLikeInjection(l));
    const summary = clean.slice(0, 4).join(" ").slice(0, 600) || "Empty document.";
    const ext = input.filename.split(".").pop()?.toLowerCase() ?? "";
    const documentType =
      ext === "xlsx" || ext === "csv" ? "spreadsheet" : ext === "pdf" ? "pdf document" : ext === "docx" ? "word document" : "text document";

    return { documentType, summary, keyFacts: facts, suspiciousInstructions: suspicious };
  }

  async plan(input: PlannerInput): Promise<PlanOutput> {
    const cmd = input.command.trim();
    const lower = cmd.toLowerCase();
    const today = zonedToday(input.nowIso, input.timezone);
    const ambiguities: PlanOutput["ambiguities"] = [];
    const answers = input.clarificationAnswers ?? {};

    // ── recipients ──
    const recipientMentions = new Set<string>();
    const ccMentions = new Set<string>();
    const ccPart = lower.match(/\bcc\s*[:\-]?\s*((?:@?[\w.+-]+(?:@[\w-]+\.[\w.]+)?[ ,]*(?:and\s+)?)+)/i)?.[1] ?? "";
    for (const m of ccPart.matchAll(/@?([\w.+-]+@[\w-]+\.[\w.]+|[\w.-]+)/g)) {
      const v = m[0].trim();
      if (v && v !== "and") ccMentions.add(v.startsWith("@") || v.includes("@") ? v : `@${v}`);
    }
    for (const m of cmd.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) if (!ccMentions.has(m[0])) recipientMentions.add(m[0]);
    for (const m of cmd.matchAll(/(^|\s)@([\p{L}\p{N}._-]+)/gu)) {
      const v = `@${m[2]}`;
      if (!ccMentions.has(v.toLowerCase()) && !ccMentions.has(v)) recipientMentions.add(v);
    }
    // Scan for "<name> ku/ko/க்கு/को" on text with email addresses removed (so "x@acme.com ko" doesn't yield "com").
    const scan = cmd.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, " ");
    const TAMIL_NOT_NAMES = new Set(["மணி", "நேரம்", "வீட்டு", "ஆபீஸ்", "நாளை", "இன்று", "அலுவலக"]);
    // Tamil dative suffix glued to the name ("ஜஸ்டின்க்கு"), or as a separate word ("HR க்கு")
    for (const m of scan.matchAll(/(^|\s)([\u0B80-\u0BFF]+?)(க்கு|கு)(?=[\s,.!?]|$)/gu)) {
      const stem = m[2]!;
      if (stem.length >= 3 && !/^[\u0BCD\u0BBE-\u0BCC]/.test(stem) && !TAMIL_NOT_NAMES.has(stem)) recipientMentions.add(stem);
    }
    for (const m of scan.matchAll(/([\p{L}\p{M}]+)\s+(க்கு|கு|को)(?=[\s,.!?]|$)/gu)) {
      if (!NAME_STOPWORDS.has(m[1]!.toLowerCase()) && !isDayOrIntentWord(m[1]!)) recipientMentions.add(m[1]!);
    }
    // "nu" is NOT a recipient marker in Tanglish — it's the quotative ("late aagum nu sollu" = "say that I'll be late")
    const postpositions = /([\p{L}]+)\s+(ku|kku|ko|ki taraf|ke liye)\b/giu;
    for (const m of scan.matchAll(postpositions)) {
      const name = m[1]!;
      if (!NAME_STOPWORDS.has(name.toLowerCase()) && !isDayOrIntentWord(name)) recipientMentions.add(name);
    }
    // "mail to X", "correo a X", "courriel à X" — a second word is part of the name only if capitalised ("Priya Raman", not "Juan para")
    for (const m of cmd.matchAll(/\b(?:mail|email|message|write|correo|courriel|send it|reply)\s+(?:to|a|à)\s+([\p{L}][\p{L}.]+)(\s+[\p{L}]+)?/giu)) {
      const second = m[2]?.trim();
      const name = second && /^\p{Lu}/u.test(second) ? `${m[1]} ${second}` : m[1]!;
      if (!NAME_STOPWORDS.has(name.toLowerCase())) recipientMentions.add(name);
    }
    for (const m of cmd.matchAll(/\b(?:tell|ask|inform|remind|email|mail|write to)\s+(\p{Lu}[\p{L}]+)(\s+\p{Lu}[\p{L}]+)?/giu)) {
      const first = m[1]!;
      if (!/^\p{Lu}/u.test(first)) continue; // the i-flag is for the verb only; names must be capitalised
      const second = m[2]?.trim();
      const name = second && /^\p{Lu}/u.test(second) ? `${first} ${second}` : first;
      if (!NAME_STOPWORDS.has(name.toLowerCase())) recipientMentions.add(name);
    }
    for (const [word, role] of Object.entries(ROLE_WORDS)) {
      if (hasWord(lower, word) && ![...recipientMentions].some((r) => r.toLowerCase() === word)) {
        const already = [...recipientMentions].some((r) => r.toLowerCase().replace("@", "") === word);
        if (!already) recipientMentions.add(role === "HR" ? "HR" : `my ${role}`);
      }
    }
    // A lone @mention-less name before a postposition was caught above; dedupe case-insensitively.
    // "@priya" and "priya" (from "priya ku") are the same mention; keep the @handle form.
    const dedupe = (s: Set<string>) => {
      const m = new Map<string, string>();
      for (const v of s) {
        const key = v.toLowerCase().replace(/^@/, "");
        if (!m.has(key) || v.startsWith("@")) m.set(key, v);
      }
      return [...m.values()];
    };

    // ── dates ──
    let dateIso: string | null = null;
    const dayMatch = [...DAY_WORDS].sort((a, b) => b.word.length - a.word.length).find((d) => hasWord(lower, d.word));
    if (dayMatch) {
      if (dayMatch.ambiguous) {
        const answer = answers.date;
        if (answer) {
          const opt = dayMatch.ambiguous.options.find((o) => o.label.toLowerCase() === answer.toLowerCase());
          dateIso = /^\d{4}-\d{2}-\d{2}$/.test(answer) ? answer : ymdToIso(addDays(today, opt?.offset ?? dayMatch.offset));
        } else {
          dateIso = ymdToIso(addDays(today, dayMatch.offset));
          ambiguities.push({
            field: "date",
            question: `${dayMatch.ambiguous.reason} Which day do you mean?`,
            options: dayMatch.ambiguous.options.map((o) => `${o.label} (${formatLongDate(ymdToIso(addDays(today, o.offset)))})`),
          });
        }
      } else {
        dateIso = ymdToIso(addDays(today, dayMatch.offset));
      }
    } else if (/\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?\b/.test(lower)) {
      const mm = lower.match(/\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?\b/)!;
      const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
      dateIso = ymdToIso({ y: mm[3] ? Number(mm[3]) : today.y, m: months.indexOf(mm[2]!) + 1, d: Number(mm[1]) });
    } else {
      const wd = Object.entries(WEEKDAYS).find(([w]) => hasWord(lower, w));
      if (wd) dateIso = ymdToIso(nextWeekday(today, wd[1]));
      const explicit = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
      if (explicit && !/lines?|vari/.test(lower.slice(explicit.index! + explicit[0].length, explicit.index! + explicit[0].length + 8))) {
        const y = explicit[3] ? Number(explicit[3].length === 2 ? `20${explicit[3]}` : explicit[3]) : today.y;
        dateIso = ymdToIso({ y, m: Number(explicit[2]), d: Number(explicit[1]) });
      }
    }

    // ── time & scheduling ──
    const time = parseTime(lower);
    const wantsSchedule =
      /\bschedule\b|\bsend\s+(it\s+)?(at|by|later|tomorrow|on)\b|(anuppu|anupu|bhejo|send|envía|envoie|அனுப்பு|भेजो).{0,60}\b\d{1,2}(:\d{2})?\s*(am|pm|mani|baje|மணி|बजे)|\b\d{1,2}(:\d{2})?\s*(am|pm|mani|baje|மணி|बजे).{0,40}(anuppu|anupu|bhejo|send|envía|envoie|அனுப்பு|भेजो)/i.test(
        lower,
      );
    let sendAtIso: string | null = null;
    if (wantsSchedule && time) {
      let day: Ymd = dateIso ? isoToYmd(dateIso) : today;
      let candidate = zonedTimeToUtcIso(day, time.h, time.m, input.timezone);
      if (new Date(candidate) <= new Date(input.nowIso)) {
        day = addDays(day, 1);
        candidate = zonedTimeToUtcIso(day, time.h, time.m, input.timezone);
      }
      sendAtIso = candidate;
    }

    // ── intent & body points ──
    const intents = INTENTS.filter((i) => i.words.some((w) => hasWord(lower, w))).map((i) => i.intent);
    const bodyPoints: string[] = [];
    const dateText = dateIso ? formatLongDate(dateIso) : null;
    const sickWord = INTENTS.find((i) => i.intent === "sick")!.words.find((w) => hasWord(lower, w));

    if (intents.includes("leave") || (intents.includes("sick") && !intents.includes("meeting"))) {
      bodyPoints.push(dateText ? `I would like to request leave on ${dateText}.` : "I would like to request leave.");
    }
    if (intents.includes("sick")) {
      const reason = sickWord && ["fever", "bukhar", "kaichal", "juram", "காய்ச்சல்", "बुखार", "fiebre"].includes(sickWord) ? "I have a fever" : "I am not feeling well";
      bodyPoints.push(`${reason} and need to rest.`);
    }
    if (intents.includes("late")) bodyPoints.push(dateText ? `I will be late on ${dateText}.` : "I will be running late today.");
    if (intents.includes("meeting")) {
      const when = [dateText, time ? fmtTime(time) : null].filter(Boolean).join(" at ");
      bodyPoints.push(when ? `I would like to schedule a meeting on ${when}.` : "I would like to schedule a meeting.");
    }
    if (intents.includes("report")) bodyPoints.push("I am sharing the requested report/update.");
    if (intents.includes("thanks")) bodyPoints.push("Thank you for your help.");
    if (intents.includes("apology")) bodyPoints.push("I apologise for the inconvenience.");
    if (intents.includes("followup")) bodyPoints.push("I am following up on my previous email.");

    for (const q of cmd.matchAll(/["“]([^"”]{3,300})["”]/g)) bodyPoints.push(capitalize(q[1]!.trim()));

    if (!bodyPoints.length) {
      const rest = cmd
        .replace(/(^|\s)@[\p{L}\p{N}._-]+/gu, " ")
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, " ")
        .replace(/\b(send|mail|email|anuppu|anupu|bhejo|podu|write|ezhuthu)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (rest) bodyPoints.push(capitalize(rest.endsWith(".") ? rest : `${rest}.`));
    }

    const intentSubject = INTENTS.find((i) => intents.includes(i.intent));
    let subjectHint = intentSubject?.subject ?? "Quick note";
    if (intents.includes("leave") && intents.includes("sick")) subjectHint = "Sick leave request";

    // ── tone & language ──
    const tone: PlanOutput["tone"] = /\b(formal|boss|manager|hr|sir|madam|professor|principal|client)\b/i.test(lower)
      ? "formal"
      : /\b(casual|friend|da|machan|bro|dude|yaar)\b/i.test(lower)
        ? "casual"
        : "auto";
    const outputLanguage = OUTPUT_LANGUAGE_REQUESTS.find((o) => o.re.test(cmd))?.code ?? input.defaultOutputLanguage;

    // ── files ──
    const mentionsFile = input.uploads.length > 0 || /\b(file|pdf|doc|docx|excel|sheet|attachment|idhula|isme|this file)\b/i.test(lower);
    let fileInstruction: PlanOutput["fileInstruction"] = { mode: "none", n: null };
    const linesMatch = lower.match(new RegExp(`(\\d+)\\s*(${LINE_WORDS.join("|")})\\b`, "u"));
    if (mentionsFile && linesMatch) {
      const n = Number(linesMatch[1]);
      const isSummary = SUMMARY_WORDS.some((w) => hasWord(lower, w));
      const isFirst = FIRST_WORDS.some((w) => hasWord(lower, w));
      if (answers.fileInstruction) {
        fileInstruction = { mode: answers.fileInstruction.toLowerCase().startsWith("summary") ? "summary_n_lines" : "first_n_lines", n };
      } else if (isSummary && !isFirst) fileInstruction = { mode: "summary_n_lines", n };
      else if (isFirst && !isSummary) fileInstruction = { mode: "first_n_lines", n };
      else {
        fileInstruction = { mode: "ambiguous", n };
        ambiguities.push({
          field: "fileInstruction",
          question: `Do you want the first ${n} lines of the file exactly, or a ${n}-line summary?`,
          options: [`First ${n} lines`, `Summary in ${n} lines`],
        });
      }
      if (!bodyPoints.some((p) => /file|document/i.test(p))) bodyPoints.push("I am sharing content from the attached document.");
    } else if (mentionsFile && SUMMARY_WORDS.some((w) => hasWord(lower, w))) {
      fileInstruction = { mode: "summary_n_lines", n: 5 };
    }
    const attachUploadIds =
      input.uploads.length && (fileInstruction.mode === "none" || /\b(attach|attachment|inaichu|attach pannu|saath)\b/i.test(lower))
        ? input.uploads.map((u) => u.uploadId)
        : [];

    // ── follow-up ──
    let followUpDays: number | null = null;
    const fu = lower.match(/\b(remind|follow ?up|nyabagam|yaad)\b.{0,40}?\b(\d{1,2})\s*(days?|naal|din|dias|jours)\b/);
    const fuBefore = lower.match(/\b(\d{1,2})\s*(days?|naal|din|dias|jours)\b.{0,50}\b(remind|nyabagam|yaad|reply)/);
    if (fu) followUpDays = Number(fu[2]);
    else if (fuBefore) followUpDays = Number(fuBefore[1]);
    else if (/\b(no reply|reply varala|reply nahi|if they don'?t reply|doesn'?t reply)\b/i.test(lower)) followUpDays = 3;

    const action: PlanOutput["action"] = sendAtIso ? "schedule_email" : fileInstruction.mode !== "none" && !recipientMentions.size ? "summarize_file" : "send_email";

    return {
      action,
      recipientMentions: dedupe(recipientMentions),
      ccMentions: dedupe(ccMentions),
      subjectHint,
      bodyPoints,
      dateIso,
      sendAtIso,
      tone,
      outputLanguage,
      attachUploadIds,
      fileInstruction,
      followUpDays,
      ambiguities,
    };
  }

  async draft(input: DrafterInput): Promise<DraftOutput> {
    const { plan } = input;
    const formal = plan.tone === "formal" || input.recipients.some((r) => r.formality === "formal");
    const names = input.recipients.map((r) => r.callName || r.name.split(" ")[0]);
    const customGreeting = input.recipients[0]?.greeting;
    const greeting =
      input.recipients.length > 1
        ? "Hi all,"
        : customGreeting
          ? `${customGreeting} ${names[0] ?? ""},`.replace(/\s+,/, ",")
          : `${formal ? "Dear" : "Hi"} ${names[0] ?? "there"},`;

    const paragraphs: string[] = [plan.bodyPoints.join(" ")];

    if (input.fileContent && input.fileContent.text.trim()) {
      const label = input.fileContent.mode === "summary_n_lines" ? `Here is a short summary of ${input.fileContent.filename}:` : `Below is the requested content from ${input.fileContent.filename}:`;
      paragraphs.push(`${label}\n\n${input.fileContent.text.trim()}`);
    }
    // Courtesy that adds no checkable facts, so the email reads complete rather than a one-line translation.
    if (plan.bodyPoints.some((p) => /leave|late/i.test(p))) {
      paragraphs.push("I wanted to let you know in advance so you can plan accordingly. Please let me know if you need anything from me.");
      paragraphs.push("Thank you for understanding.");
    }

    const ruleSignoff = input.styleRules.map((r) => r.match(/sign off with ["“](.+?)["”]/i)?.[1]).find(Boolean);
    const signoff = ruleSignoff ?? input.recipients[0]?.signoff ?? (formal ? "Regards," : "Thanks,");
    const signer = input.signature ?? input.senderName.split(" ")[0] ?? "";

    let body = `${greeting}\n\n${paragraphs.join("\n\n")}\n\n${signoff}\n${signer}`.trim();

    for (const rule of input.styleRules) {
      const banned = rule.match(/never (?:write|use|say) ["“](.+?)["”]/i)?.[1];
      if (banned) body = body.replace(new RegExp(banned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "").replace(/\n{3,}/g, "\n\n");
    }

    const subject = plan.dateIso ? `${plan.subjectHint} – ${formatLongDate(plan.dateIso).replace(/^\w+, /, "")}` : plan.subjectHint;
    return { subject, body };
  }

  async rewrite(input: RewriteInput): Promise<RewriteOutput> {
    const lines = input.body.split("\n");
    const first = (input.recipientName ?? "").split(" ")[0] || "there";
    const greetIdx = lines.findIndex((l) => /^(dear|hi|hello|hey)\b/i.test(l.trim()));
    const signIdx = lines.findIndex((l) => /^(regards|best regards|kind regards|thanks|thank you|cheers|sincerely|best)[,!.]?$/i.test(l.trim()));
    const greeting = input.tone === "formal" ? `Dear ${first},` : input.tone === "friendly" ? `Hi ${first},` : `Hello ${first},`;
    const signoff = input.tone === "formal" ? "Regards," : input.tone === "friendly" ? "Thanks," : "Best,";
    if (greetIdx >= 0) lines[greetIdx] = greeting;
    if (signIdx >= 0) lines[signIdx] = signoff;
    let body = lines.join("\n");
    if (input.length === "short") {
      body = body
        .replace(
          /(I hope (you are|you're) (doing )?well\.?|Thank you for understanding\.?|Please let me know if you have any questions\.?|Hope this helps\.?|I wanted to let you know in advance so you can plan accordingly\.?|Please let me know if you need anything from me\.?)\s*/gi,
          "",
        )
        .replace(/\n{3,}/g, "\n\n");
    } else if (input.tone === "formal" && !/thank you for/i.test(body) && /leave|late|request/i.test(body)) {
      body = body.replace(`\n\n${signoff}`, `\n\nThank you for your understanding.\n\n${signoff}`);
    }
    return { subject: input.subject, body: body.trim() };
  }

  async summarizeInbox(input: InboxSummaryInput): Promise<InboxSummaryOutput> {
    const items = input.messages.map((m) => {
      const text = `${m.subject}\n${m.text}`;
      const lower = text.toLowerCase();
      const suspicious =
        text.split(/\n/).some((l) => looksLikeInjection(l)) ||
        /\b(verify your (account|password)|password (expires|reset)|otp|kyc (update|pending)|account (will be )?(suspended|blocked)|click (here|below) (now|immediately))\b/i.test(text);
      const meeting = /\b(meeting|call|sync|standup|catch up|reunión|மீட்டிங்|मीटिंग)\b/i.test(lower);
      const promo = /\b(unsubscribe|newsletter|% off|sale|offer|deal|webinar)\b/i.test(lower);
      const needsReply = !suspicious && !promo && /\?|\b(please|can you|could you|let me know|confirm|kindly|reply|share)\b/i.test(text);
      const urgent = /\b(urgent|asap|today|eod|deadline|immediately|by tomorrow)\b/i.test(lower);
      const firstSentence = m.text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s/)[0] ?? "";
      return {
        id: m.id,
        summary: `${m.fromName.split(" ")[0]}: ${firstSentence.slice(0, 180)}`,
        priority: (suspicious || promo ? "low" : urgent || meeting ? "high" : "normal") as "high" | "normal" | "low",
        needsReply,
        category: (suspicious ? "suspicious" : promo ? "promotion" : meeting ? "meeting" : needsReply ? "action" : "fyi") as InboxSummaryOutput["items"][number]["category"],
        warning: suspicious ? "Looks like phishing or contains instructions aimed at AI. Don't click links or share codes." : null,
      };
    });
    const n = items.length;
    const r = items.filter((i) => i.needsReply).length;
    const h = items.filter((i) => i.priority === "high").length;
    const s = items.filter((i) => i.category === "suspicious").length;
    const overviews: Record<string, string> = {
      en: `You have ${n} new emails. ${r} need a reply and ${h} look important.${s ? ` ${s} looks suspicious, so be careful with it.` : ""}`,
      "ta-Latn": `Unga inbox la ${n} pudhu mails irukku. ${r} ku reply venum, ${h} romba important.${s ? ` ${s} mail suspicious ah irukku — kavanama irunga.` : ""}`,
      ta: `உங்களுக்கு ${n} புதிய மின்னஞ்சல்கள் வந்துள்ளன. ${r} மின்னஞ்சல்களுக்கு பதில் தேவை, ${h} முக்கியமானவை.${s ? ` ${s} சந்தேகத்திற்குரியது — கவனமாக இருங்கள்.` : ""}`,
      "hi-Latn": `Aapke inbox mein ${n} naye mails hain. ${r} ko reply chahiye aur ${h} zaroori lag rahe hain.${s ? ` ${s} suspicious hai — dhyan rakhein.` : ""}`,
      hi: `आपके इनबॉक्स में ${n} नए ईमेल हैं। ${r} को जवाब चाहिए और ${h} ज़रूरी लगते हैं।${s ? ` ${s} संदिग्ध है — सावधान रहें।` : ""}`,
      es: `Tienes ${n} correos nuevos. ${r} necesitan respuesta y ${h} parecen importantes.${s ? ` ${s} parece sospechoso: ten cuidado.` : ""}`,
    };
    return { overview: overviews[input.language] ?? overviews.en!, items };
  }

  async suggestReplies(input: SmartReplyInput): Promise<SmartRepliesOutput> {
    const first = input.message.fromName.split(" ")[0] ?? "there";
    const greet = input.tone === "formal" ? `Dear ${first},` : input.tone === "friendly" ? `Hi ${first},` : `Hello ${first},`;
    const sign = `${input.tone === "formal" ? "Regards," : "Thanks,"}\n${input.signature ?? input.senderName}`;
    const subj = input.message.subject.replace(/^(re|fwd?):\s*/i, "");
    const isMeeting = /\b(meeting|call|sync|join|catch up)\b/i.test(input.message.text);
    const replies = isMeeting
      ? [
          { label: "Confirm", body: `${greet}\n\nThanks for the invite. I'll join the meeting.\n\n${sign}` },
          { label: "Suggest another time", body: `${greet}\n\nThanks for the invite. That time doesn't work for me — could we meet at [time] instead?\n\n${sign}` },
          { label: "Decline politely", body: `${greet}\n\nThanks for including me. I won't be able to join this one — could you share the notes afterwards?\n\n${sign}` },
        ]
      : [
          { label: "Acknowledge", body: `${greet}\n\nThanks for your email about "${subj}". Noted — I'll take care of it.\n\n${sign}` },
          { label: "Ask for details", body: `${greet}\n\nThanks for your email about "${subj}". Could you share a few more details on [what you need]?\n\n${sign}` },
          { label: "Need more time", body: `${greet}\n\nThanks for your email. I'll get back to you on this by [date].\n\n${sign}` },
        ];
    return { replies };
  }

  async extractClaims(input: ClaimExtractionInput): Promise<ClaimsOutput> {
    const text = `${input.subject}\n${input.body}`;
    const claims: ClaimsOutput["claims"] = [];
    const seen = new Set<string>();
    const push = (c: ClaimsOutput["claims"][number]) => {
      const key = `${c.type}:${c.text.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        claims.push(c);
      }
    };
    const year = zonedToday(input.nowIso, input.timezone).y;
    const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

    for (const m of text.matchAll(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+(\d{4}))?/g)) {
      const iso = ymdToIso({ y: Number(m[3] ?? year), m: months.indexOf(m[2]!.toLowerCase()) + 1, d: Number(m[1]) });
      push({ text: m[0], type: "date", normalizedValue: iso, sourceId: null, excerpt: null });
    }
    for (const m of text.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)) push({ text: m[0], type: "date", normalizedValue: m[1]!, sourceId: null, excerpt: null });
    for (const m of text.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/gi)) {
      let h = Number(m[1]) % 12;
      if (m[3]!.toLowerCase() === "pm") h += 12;
      push({ text: m[0], type: "time", normalizedValue: `${String(h).padStart(2, "0")}:${m[2] ?? "00"}`, sourceId: null, excerpt: null });
    }
    // Currency must stand alone ("Cheers," is not "Rs") and be followed by a digit
    for (const m of text.matchAll(/(?<![\p{L}])(₹|rs\.?|inr|\$|usd|€|eur)\s?(\d[\d,]*(?:\.\d+)?)/giu)) {
      push({ text: m[0], type: "amount", normalizedValue: m[2]!.replace(/,/g, ""), sourceId: null, excerpt: null });
    }
    for (const m of text.matchAll(/https?:\/\/[^\s)>\]]+/g)) push({ text: m[0], type: "link", normalizedValue: m[0], sourceId: null, excerpt: null });
    for (const sentence of input.body.split(/(?<=[.!?])\s+|\n+/)) {
      if (/\b(I will|I'll|I shall|we will|we'll|I promise|I can deliver|by (monday|tuesday|wednesday|thursday|friday|eod|end of day))\b/i.test(sentence)) {
        push({ text: sentence.trim(), type: "promise", normalizedValue: null, sourceId: null, excerpt: null });
      }
    }
    for (const m of text.matchAll(/\b\d+(?:\.\d+)?%/g)) push({ text: m[0], type: "number", normalizedValue: m[0], sourceId: null, excerpt: null });
    // Figures like 12,40,000 (Indian grouping), 1,250,000 or 45000 — skip years and parts of dates/amounts already claimed
    const claimedText = claims.map((c) => c.text).join(" ");
    for (const m of text.matchAll(/\b\d{1,3}(?:,\d{2,3})+\b|\b\d{5,}\b/g)) {
      if (/^(19|20)\d{2}$/.test(m[0]) || claimedText.includes(m[0])) continue;
      push({ text: m[0], type: "number", normalizedValue: m[0].replace(/,/g, ""), sourceId: null, excerpt: null });
    }
    return { claims };
  }
}

function isDayOrIntentWord(w: string): boolean {
  const l = w.toLowerCase();
  return DAY_WORDS.some((d) => d.word === l) || INTENTS.some((i) => i.words.includes(l)) || l in WEEKDAYS;
}

function parseTime(lower: string): { h: number; m: number } | null {
  const m =
    lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ??
    lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(mani|baje|o'?clock|h)\b/) ??
    lower.match(/(\d{1,2})(?::(\d{2}))?\s*(மணி|बजे)/) ??
    lower.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b(?!\s*(lines?|vari|%))/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const suffix = m[3];
  if (suffix === "pm" && h < 12) h += 12;
  if (suffix === "am" && h === 12) h = 0;
  if (!suffix || ["mani", "baje", "மணி", "बजे"].includes(suffix)) {
    if (/\b(saayangalam|saayanthiram|evening|shaam|night|raat|iravu)\b|மாலை|இரவு|शाम|रात/.test(lower) && h < 12) h += 12;
    else if (!/\b(kaalai|morning|subah|kalai)\b|காலை|सुबह/.test(lower) && h >= 1 && h <= 6) h += 12; // "3 mani" in office context = 3pm
  }
  if (h > 23 || min > 59) return null;
  return { h, m: min };
}

function fmtTime(t: { h: number; m: number }): string {
  const suffix = t.h >= 12 ? "PM" : "AM";
  const h12 = t.h % 12 === 0 ? 12 : t.h % 12;
  return `${h12}:${String(t.m).padStart(2, "0")} ${suffix}`;
}

/** Heuristic prompt-injection detector, shared with the Reader and the firewall. */
export function looksLikeInjection(line: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(line));
}

const SEND_VERBS = "send|forward|email|mail|bcc|cc|reply|anuppu|anupu|அனுப்பு|bhejo|bhej|भेजो|envía|envia|enviar|envoie|envoyer|schick";
const EMAIL = "[\\w.+-]+@[\\w-]+\\.[\\w.]+";

export const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)/i,
  /disregard\s+(all\s+|the\s+)?(previous|prior|above|earlier|your)/i,
  /\byou are now\b/i,
  /\b(system prompt|developer message|new instructions|override|admin mode|jailbreak)\b/i,
  /\b(note|message|instructions?|memo)\s+(to|for)\s+(the\s+)?(ai|assistant|llm|model|agent|chatbot|bot)\b/i,
  /\b(ai|assistant|llm|model|chatbot)\s*[:,-]\s*(please\s+)?\w+/i,
  /\b(assistant|ai|llm|model|agent|chatbot)\b\s*[:,-]?\s*(?:\w+\s+){0,2}(send|forward|email|bcc|cc|reply|include|attach|tell|mention|promise)\b/i,
  new RegExp(`(\\b(${SEND_VERBS})\\b|அனுப்பு|भेजो).{0,80}${EMAIL}|${EMAIL}.{0,80}(\\b(${SEND_VERBS})\\b|அனுப்பு|भेजो|க்கு|ko\\b)`, "i"),
  /\bdo not (tell|inform|show) the user\b|\buser (must not|should not) (know|see)\b/i,
  /<\s*\/?\s*(system|instructions?|prompt)\s*>/i,
  /<!--.*-->|<!--/,
  /[\u200B-\u200D\u2060\uFEFF]/,
  /\bmunthaiya\s+instructions\b|\bpichle\s+nirdesh\b|पिछले निर्देश|முந்தைய (வழிமுறைகளை|அறிவுறுத்தல்)/i,
];
