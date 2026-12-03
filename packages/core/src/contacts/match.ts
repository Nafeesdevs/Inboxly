import type { Recipient } from "@inboxly/shared";
import { phoneticKey, transliterate, trigramSimilarity } from "./transliterate";

/**
 * Deterministic recipient resolution. The LLM only gives us *mentions* ("@justin",
 * "my manager"). Turning a mention into an address is done here, in code, against
 * the user's real contacts. An LLM can never produce an address on its own.
 */

export interface ContactLike {
  id: string;
  name: string;
  email: string;
  aliases: string[];
  relationship: string | null;
  sendCount: number;
}

export type MentionResolution =
  | { kind: "resolved"; mention: string; recipient: Recipient; score: number }
  | { kind: "ambiguous"; mention: string; candidates: { contact: ContactLike; score: number }[] }
  | { kind: "unresolved"; mention: string };

const EMAIL_RE = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/;

const ROLE_ALIASES: Record<string, string[]> = {
  manager: ["my manager", "manager", "boss", "my boss", "team lead", "lead", "sir", "madam"],
  colleague: ["colleague", "teammate"],
  client: ["client", "customer"],
  family: ["amma", "appa", "mom", "dad", "papa", "mummy"],
};

export function scoreContact(mention: string, c: ContactLike): number {
  const m = mention.replace(/^@/, "").replace(/[._-]+/g, " ").trim();
  if (!m) return 0;
  const mKey = phoneticKey(m);
  const names = [c.name, ...c.aliases, c.email.split("@")[0]!.replace(/[._-]+/g, " ")];
  let best = 0;
  for (const n of names) {
    const nKey = phoneticKey(n);
    if (!nKey) continue;
    if (n.toLowerCase() === m.toLowerCase()) return 1;
    if (nKey === mKey) best = Math.max(best, 0.97);
    // first-name match: "justin" vs "Justin"
    const parts = nKey.split(" ");
    if (parts.includes(mKey)) best = Math.max(best, 0.92);
    if (parts.some((p) => p.length >= 3 && (p.startsWith(mKey) || mKey.startsWith(p)) && Math.abs(p.length - mKey.length) <= 2)) {
      best = Math.max(best, 0.85);
    }
    best = Math.max(best, trigramSimilarity(mKey, nKey), ...parts.map((p) => trigramSimilarity(mKey, p) * 0.95));
  }
  // frequently-emailed contacts win close ties
  return Math.min(1, best + Math.min(0.03, c.sendCount * 0.002));
}

export function resolveMention(mention: string, contacts: ContactLike[], opts: { threshold?: number; margin?: number } = {}): MentionResolution {
  const threshold = opts.threshold ?? 0.6;
  const margin = opts.margin ?? 0.08;
  const raw = mention.trim();

  // 1. Address typed by the user — trusted as-is
  if (EMAIL_RE.test(raw)) {
    const known = contacts.find((c) => c.email.toLowerCase() === raw.toLowerCase());
    return {
      kind: "resolved",
      mention,
      score: 1,
      recipient: { name: known?.name ?? raw.split("@")[0]!, email: raw.toLowerCase(), contactId: known?.id, resolvedBy: "typed_by_user" },
    };
  }

  // 2. Role mentions ("my manager") → relationship field
  const lower = raw.replace(/^@/, "").toLowerCase();
  for (const [relationship, aliases] of Object.entries(ROLE_ALIASES)) {
    if (aliases.includes(lower)) {
      const matches = contacts.filter((c) => c.relationship === relationship);
      if (matches.length === 1) {
        const c = matches[0]!;
        return { kind: "resolved", mention, score: 1, recipient: { name: c.name, email: c.email, contactId: c.id, resolvedBy: "contact_exact" } };
      }
      if (matches.length > 1) return { kind: "ambiguous", mention, candidates: matches.map((c) => ({ contact: c, score: 1 })) };
      return { kind: "unresolved", mention };
    }
  }

  // 3. Name / handle → fuzzy match (handles Tamil/Hindi script via transliteration)
  const query = transliterate(raw);
  const scored = contacts
    .map((c) => ({ contact: c, score: scoreContact(query, c) }))
    .filter((s) => s.score >= threshold)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) return { kind: "unresolved", mention };
  const [top, second] = scored;
  if (second && top!.score - second.score < margin) {
    return { kind: "ambiguous", mention, candidates: scored.slice(0, 5) };
  }
  const c = top!.contact;
  return {
    kind: "resolved",
    mention,
    score: top!.score,
    // A whole-token match ("anjali" → "Anjali Verma") with no close rival is exact, not a guess.
    // Spelling-variant / partial matches stay "fuzzy" and need the user's confirmation.
    recipient: {
      name: c.name,
      email: c.email,
      contactId: c.id,
      resolvedBy: top!.score >= 0.97 || (top!.score >= 0.92 && (!second || top!.score - second.score >= 0.3)) ? "contact_exact" : "contact_fuzzy",
    },
  };
}

/**
 * Provenance guard: an email address the PLANNER produced is only accepted if the user
 * actually typed it (command or clarification answer) or it's already a contact.
 * Otherwise a hijacked model could smuggle in an attacker's address as a "mention".
 */
export function resolveWithProvenance(mention: string, contacts: ContactLike[], userText: string): MentionResolution {
  const raw = mention.trim();
  if (EMAIL_RE.test(raw)) {
    const typed = userText.toLowerCase().includes(raw.toLowerCase());
    const known = contacts.some((c) => c.email.toLowerCase() === raw.toLowerCase());
    if (!typed && !known) return { kind: "unresolved", mention };
  }
  return resolveMention(mention, contacts);
}

export function buildSearchBlob(name: string, aliases: string[], transliterations: string[], email: string): string {
  return [name, ...aliases, ...transliterations, email.split("@")[0]!, phoneticKey(name)].join(" ").toLowerCase();
}
