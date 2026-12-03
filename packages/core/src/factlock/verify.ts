import { dateSurfaceForms, type ClaimSourceType, type ClaimType } from "@inboxly/shared";
import type { ClaimSource, ClaimsOutput, PlanOutput } from "@inboxly/llm";

/**
 * FACT-LOCK verification. The LLM proposes claims and (optionally) a source excerpt.
 * This code decides. An excerpt only counts if it literally exists in the cited source
 * AND shares meaningful content with the claim — so a model can't "verify" a fabricated
 * fact by citing an unrelated word that happens to exist.
 */

export interface VerifiedClaim {
  text: string;
  type: ClaimType;
  normalizedValue: string | null;
  sourceType: ClaimSourceType;
  sourceRef: string | null;
  sourceExcerpt: string | null;
  verified: boolean;
}

const STOP = new Set(
  "the a an and or but to of in on at for with from by is am are was were be been i you we they he she it my your our their this that these those will would can could should have has had do does did not no as so if then than please kindly regards thanks thank hi hello dear".split(
    " ",
  ),
);

export function normalizeForMatch(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/[^\p{L}\p{N}@./:%₹$€\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function contentTokens(s: string): string[] {
  return normalizeForMatch(s)
    .split(" ")
    .map((t) => t.replace(/^[.:/-]+|[.:/-]+$/g, ""))
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

function overlapRatio(claim: string, source: string): number {
  const c = new Set(contentTokens(claim));
  if (!c.size) return 0;
  const s = new Set(contentTokens(source));
  let hit = 0;
  for (const t of c) if (s.has(t) || [...s].some((x) => x.length >= 5 && t.length >= 5 && (x.startsWith(t.slice(0, 5)) || t.startsWith(x.slice(0, 5))))) hit++;
  return hit / c.size;
}

function timeForms(hhmm: string): string[] {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = mStr ?? "00";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const ap = h >= 12 ? "pm" : "am";
  const forms = [`${h12}${ap}`, `${h12} ${ap}`, `${h12}:${m}`, `${h}:${m}`, `${String(h).padStart(2, "0")}:${m}`, `${h12}:${m} ${ap}`, `${h12}:${m}${ap}`];
  if (m === "00") forms.push(`${h12} mani`, `${h12} baje`, `${h12} o'clock`, `${h}h`);
  return forms;
}

export interface VerifyContext {
  plan: PlanOutput;
  recipientNames: string[];
  senderName: string;
  signature: string | null;
}

export function verifyClaims(extracted: ClaimsOutput["claims"], sources: ClaimSource[], ctx: VerifyContext): VerifiedClaim[] {
  const norm = sources.map((s) => ({ ...s, n: normalizeForMatch(s.text) }));
  const commandSrc = norm.find((s) => s.type === "command");
  const planSrc = norm.find((s) => s.type === "plan");

  const ok = (c: ClaimsOutput["claims"][number], src: (typeof norm)[number], excerpt: string): VerifiedClaim => ({
    text: c.text,
    type: c.type,
    normalizedValue: c.normalizedValue,
    sourceType: src.type === "plan" ? "command" : (src.type as ClaimSourceType),
    sourceRef: src.id,
    sourceExcerpt: excerpt.slice(0, 300),
    verified: true,
  });

  // Language-neutral facts (figures, money, links) must be grounded in what the user typed or the raw file —
  // never in the Planner's own output, which a hijacked model could fill with anything.
  const LITERAL_TYPES = new Set(["amount", "number", "link"]);

  return extracted.map((c) => {
    const pool = LITERAL_TYPES.has(c.type) ? norm.filter((s) => s.type !== "plan") : norm;
    // 1. Model-cited excerpt — trusted only if it really exists and is relevant
    if (c.sourceId && c.excerpt && c.excerpt.trim().length >= 2) {
      const src = pool.find((s) => s.id === c.sourceId);
      const ex = normalizeForMatch(c.excerpt);
      if (src && ex && src.n.includes(ex)) {
        const relevant =
          overlapRatio(c.text, c.excerpt) >= 0.34 ||
          (c.normalizedValue !== null && ex.includes(normalizeForMatch(c.normalizedValue))) ||
          (c.type === "date" && c.normalizedValue !== null && ctx.plan.dateIso === c.normalizedValue);
        if (relevant) return ok(c, src, c.excerpt);
      }
    }

    // 2. Deterministic checks by claim type
    switch (c.type) {
      case "date": {
        const iso = c.normalizedValue;
        if (iso && planSrc && (ctx.plan.dateIso === iso || ctx.plan.sendAtIso?.startsWith(iso))) {
          return ok(c, planSrc, `date resolved from your command: ${iso}`);
        }
        if (iso) {
          const forms = dateSurfaceForms(iso);
          for (const s of norm) {
            const f = forms.find((form) => s.n.includes(form) && !/^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/.test(form));
            if (f) return ok(c, s, f);
          }
        }
        // weekday-only mentions that match the plan date
        if (/^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i.test(c.text.trim()) && planSrc && ctx.plan.dateIso) {
          const forms = dateSurfaceForms(ctx.plan.dateIso);
          if (forms.includes(c.text.trim().toLowerCase())) return ok(c, planSrc, `weekday of ${ctx.plan.dateIso}`);
        }
        break;
      }
      case "time": {
        if (c.normalizedValue) {
          const forms = timeForms(c.normalizedValue);
          for (const s of norm) {
            const f = forms.find((form) => s.n.includes(form));
            if (f) return ok(c, s, f);
          }
          if (planSrc && ctx.plan.sendAtIso) return ok(c, planSrc, "scheduled send time");
        }
        break;
      }
      case "amount":
      case "number": {
        const digits = (c.normalizedValue ?? c.text).replace(/[^\d.%]/g, "");
        if (digits.length) {
          for (const s of pool) if (s.n.replace(/[^\d.%\s]/g, " ").split(/\s+/).includes(digits)) return ok(c, s, digits);
        }
        break;
      }
      case "link": {
        // Links are only ever trusted when the user typed them.
        const url = (c.normalizedValue ?? c.text).toLowerCase();
        if (commandSrc && commandSrc.text.toLowerCase().includes(url)) return ok(c, commandSrc, url);
        break;
      }
      case "name": {
        const names = [...ctx.recipientNames, ctx.senderName, ctx.signature ?? ""].filter(Boolean).map(normalizeForMatch);
        const n = normalizeForMatch(c.text);
        if (names.some((x) => x.includes(n) || n.includes(x.split(" ")[0] ?? "\u0000"))) {
          return { text: c.text, type: c.type, normalizedValue: c.normalizedValue, sourceType: "contact", sourceRef: "recipients", sourceExcerpt: c.text, verified: true };
        }
        for (const s of norm) if (s.n.includes(n)) return ok(c, s, c.text);
        break;
      }
      default:
        break;
    }

    // 3. Semantic overlap with what the user said (promises, deadlines, other)
    let best: { src: (typeof norm)[number]; ratio: number; excerpt: string } | null = null;
    for (const s of pool) {
      const segments = s.text.split(/(?<=[.!?\n])\s+|\n+/).filter(Boolean);
      for (const seg of segments.length ? segments : [s.text]) {
        const r = overlapRatio(c.text, seg);
        if (!best || r > best.ratio) best = { src: s, ratio: r, excerpt: seg };
      }
    }
    const threshold = c.type === "promise" || c.type === "deadline" ? 0.6 : 0.5;
    if (best && best.ratio >= threshold) return ok(c, best.src, best.excerpt);

    return {
      text: c.text,
      type: c.type,
      normalizedValue: c.normalizedValue,
      sourceType: "none",
      sourceRef: null,
      sourceExcerpt: null,
      verified: false,
    };
  });
}
