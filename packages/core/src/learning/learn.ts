import { diffWords } from "diff";

/**
 * EDIT-LEARNING LOOP. Instead of asking users to write style instructions (which
 * they don't, and which Copilot users report don't work), learn from what they
 * actually change between the AI draft and the email they send.
 */

export interface EditAnalysis {
  editDistancePct: number;
  removedPhrases: string[];
  addedPhrases: string[];
  aiSignoff: string | null;
  finalSignoff: string | null;
  aiWords: number;
  finalWords: number;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

const SIGNOFF_RE = /^(regards|best regards|kind regards|warm regards|thanks|thank you|thanks and regards|cheers|best|sincerely|yours sincerely|yours truly|with regards|many thanks)[,!.]?$/i;

export function findSignoff(body: string): string | null {
  const lines = body.split(/\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 4); i--) {
    if (SIGNOFF_RE.test(lines[i]!)) return lines[i]!;
  }
  return null;
}

function cleanPhrase(p: string): string {
  return p.replace(/\s+/g, " ").replace(/^[\s,.;:!-]+|[\s,;:-]+$/g, "").trim();
}

export function analyzeEdit(aiBody: string, finalBody: string): EditAnalysis {
  const parts = diffWords(aiBody, finalBody);
  let changed = 0;
  const removed: string[] = [];
  const added: string[] = [];
  // One diff chunk can span several edits ("Thank you for understanding.\n\nRegards,") — split it into
  // separate phrases at line breaks and sentence ends, so each learned rule is one clean phrase.
  const phrases = (v: string) =>
    v
      .split(/\n+|(?<=[.!?])\s+/)
      .map(cleanPhrase)
      .filter((c) => words(c).length >= 2 || c.length >= 8);
  for (const p of parts) {
    if (p.removed) {
      changed += words(p.value).length;
      removed.push(...phrases(p.value));
    } else if (p.added) {
      changed += words(p.value).length;
      added.push(...phrases(p.value));
    }
  }
  const aiWords = words(aiBody).length;
  const finalWords = words(finalBody).length;
  const total = aiWords + finalWords;
  return {
    editDistancePct: total ? Math.round((changed / total) * 1000) / 10 : 0,
    removedPhrases: removed.slice(0, 20),
    addedPhrases: added.slice(0, 20),
    aiSignoff: findSignoff(aiBody),
    finalSignoff: findSignoff(finalBody),
    aiWords,
    finalWords,
  };
}

export interface DerivedRule {
  ruleText: string;
  kind: "remove_phrase" | "prefer_phrase" | "signoff" | "greeting" | "length" | "other";
  evidenceCount: number;
  confidence: number;
}

/** Turn a history of edits into rules. A pattern must repeat before it becomes a rule. */
export function deriveRules(history: EditAnalysis[], minEvidence = 2): DerivedRule[] {
  const rules: DerivedRule[] = [];
  const conf = (n: number) => Math.min(0.95, 0.3 + 0.2 * n);

  const removedCounts = new Map<string, { phrase: string; n: number }>();
  for (const h of history) {
    for (const p of new Set(h.removedPhrases.map((x) => x.toLowerCase()))) {
      const original = h.removedPhrases.find((x) => x.toLowerCase() === p)!;
      if (SIGNOFF_RE.test(original)) continue; // handled by the sign-off rule
      const cur = removedCounts.get(p) ?? { phrase: original, n: 0 };
      cur.n++;
      removedCounts.set(p, cur);
    }
  }
  for (const { phrase, n } of removedCounts.values()) {
    if (n >= minEvidence) rules.push({ ruleText: `Never write "${phrase}"`, kind: "remove_phrase", evidenceCount: n, confidence: conf(n) });
  }

  const signoffs = new Map<string, number>();
  for (const h of history) {
    if (h.finalSignoff && h.finalSignoff !== h.aiSignoff) signoffs.set(h.finalSignoff, (signoffs.get(h.finalSignoff) ?? 0) + 1);
  }
  const topSignoff = [...signoffs.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topSignoff && topSignoff[1] >= minEvidence) {
    rules.push({ ruleText: `Sign off with "${topSignoff[0]}"`, kind: "signoff", evidenceCount: topSignoff[1], confidence: conf(topSignoff[1]) });
  }

  const shortened = history.filter((h) => h.aiWords > 0 && h.finalWords / h.aiWords <= 0.7);
  if (shortened.length >= Math.max(3, minEvidence) && shortened.length / history.length >= 0.6) {
    const avg = Math.round(shortened.reduce((s, h) => s + h.finalWords, 0) / shortened.length);
    rules.push({ ruleText: `Keep emails short (about ${avg} words)`, kind: "length", evidenceCount: shortened.length, confidence: conf(shortened.length) });
  }

  return rules;
}
