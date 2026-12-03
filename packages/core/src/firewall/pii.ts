/**
 * Deterministic sensitive-data detectors. These are a security gate, so they are
 * plain code with checksums — never an LLM, which could be talked out of it.
 */

// Verhoeff tables (Aadhaar's last digit is a Verhoeff checksum)
const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function verhoeffValid(num: string): boolean {
  if (!/^\d+$/.test(num)) return false;
  let c = 0;
  const digits = num.split("").reverse().map(Number);
  for (let i = 0; i < digits.length; i++) c = D[c]![P[i % 8]![digits[i]!]!]!;
  return c === 0;
}

export function luhnValid(num: string): boolean {
  if (!/^\d{12,19}$/.test(num)) return false;
  let sum = 0;
  let dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export interface PiiHit {
  kind: "aadhaar" | "pan" | "card" | "ifsc_account" | "password" | "api_key" | "otp" | "passport";
  label: string;
  /** masked preview, never the full value */
  preview: string;
}

const mask = (v: string) => (v.length <= 4 ? "****" : `${"*".repeat(Math.max(0, v.length - 4))}${v.slice(-4)}`);

export function scanPii(text: string): PiiHit[] {
  const hits: PiiHit[] = [];

  // Aadhaar: 12 digits, first digit 2-9, optional spaces/hyphens, valid Verhoeff checksum
  for (const m of text.matchAll(/\b([2-9]\d{3})[\s-]?(\d{4})[\s-]?(\d{4})\b/g)) {
    const n = `${m[1]}${m[2]}${m[3]}`;
    if (verhoeffValid(n)) hits.push({ kind: "aadhaar", label: "Aadhaar number", preview: mask(n) });
  }

  // PAN: 5 letters, 4 digits, 1 letter; 4th char encodes holder type
  for (const m of text.matchAll(/\b([A-Z]{3}[ABCFGHLJPTK][A-Z]\d{4}[A-Z])\b/g)) {
    hits.push({ kind: "pan", label: "PAN number", preview: mask(m[1]!) });
  }

  // Payment cards: 13-19 digits with separators, Luhn-valid
  for (const m of text.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) {
    const n = m[0].replace(/[ -]/g, "");
    if (n.length >= 13 && n.length <= 19 && luhnValid(n) && !hits.some((h) => h.kind === "aadhaar" && n.endsWith(h.preview.slice(-4)))) {
      hits.push({ kind: "card", label: "Payment card number", preview: mask(n) });
    }
  }

  // IFSC + bank account together
  if (/\b[A-Z]{4}0[A-Z0-9]{6}\b/.test(text) && /\b(a\/c|account|acct)\b[^\d]{0,20}\d{9,18}\b/i.test(text)) {
    hits.push({ kind: "ifsc_account", label: "Bank account + IFSC", preview: "IFSC + account number" });
  }

  // Passwords / credentials shared in plain text
  for (const m of text.matchAll(/\b(password|passwd|pwd|passcode|pin)\s*(?:is|:|=|-)\s*(\S{4,})/gi)) {
    hits.push({ kind: "password", label: "Password", preview: `${m[1]}: ${mask(m[2]!)}` });
  }
  for (const m of text.matchAll(/\b(sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,})\b/g)) {
    hits.push({ kind: "api_key", label: "API key / secret token", preview: mask(m[1]!) });
  }
  for (const m of text.matchAll(/\b(otp|one[- ]time (?:password|code)|verification code)\b[^\d]{0,15}(\d{4,8})\b/gi)) {
    hits.push({ kind: "otp", label: "OTP / verification code", preview: mask(m[2]!) });
  }
  for (const m of text.matchAll(/\bpassport\b[^A-Z0-9]{0,15}([A-Z][0-9]{7})\b/gi)) {
    hits.push({ kind: "passport", label: "Passport number", preview: mask(m[1]!) });
  }

  return hits;
}
