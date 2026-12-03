/**
 * Lightweight transliteration + phonetic normalisation so that
 * "ஜஸ்டின்", "Justyn", "justin" and "Jastin" all land near the same contact.
 * Not a full ISO-15919 implementation — just enough for name matching.
 */

const TAMIL_VOWELS: Record<string, string> = {
  அ: "a", ஆ: "aa", இ: "i", ஈ: "ee", உ: "u", ஊ: "oo", எ: "e", ஏ: "ee", ஐ: "ai", ஒ: "o", ஓ: "oo", ஔ: "au",
};
const TAMIL_CONSONANTS: Record<string, string> = {
  க: "k", ங: "ng", ச: "s", ஞ: "nj", ட: "d", ண: "n", த: "th", ந: "n", ப: "p", ம: "m", ய: "y", ர: "r", ல: "l",
  வ: "v", ழ: "zh", ள: "l", ற: "r", ன: "n", ஜ: "j", ஷ: "sh", ஸ: "s", ஹ: "h", க்ஷ: "ksh",
};
const TAMIL_SIGNS: Record<string, string> = {
  "ா": "aa", "ி": "i", "ீ": "ee", "ு": "u", "ூ": "oo", "ெ": "e", "ே": "ee", "ை": "ai", "ொ": "o", "ோ": "oo", "ௌ": "au", "்": "",
};

const DEVA_VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऋ: "ri",
};
const DEVA_CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh",
  ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l",
  व: "v", श: "sh", ष: "sh", स: "s", ह: "h", ज़: "z", फ़: "f", क़: "q", ख़: "kh", ग़: "g",
};
const DEVA_SIGNS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "्": "", "ं": "n", "ः": "h", "ँ": "n", "ृ": "ri",
};

/**
 * Consonants carry an inherent "a" unless followed by a vowel sign or virama.
 * Word-final bare consonants: Tamil keeps the "a"; Hindi drops it (schwa deletion).
 */
function transliterateAbugida(
  input: string,
  vowels: Record<string, string>,
  consonants: Record<string, string>,
  signs: Record<string, string>,
  finalSchwa: boolean,
): string {
  let out = "";
  const chars = [...input];
  const isLetter = (c: string | undefined) => c !== undefined && (consonants[c] !== undefined || vowels[c] !== undefined);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const next = chars[i + 1];
    if (vowels[ch] !== undefined) {
      out += vowels[ch];
    } else if (consonants[ch] !== undefined) {
      out += consonants[ch];
      if (next !== undefined && signs[next] !== undefined) continue; // sign supplies the vowel
      if (isLetter(next)) out += "a";
      else if (finalSchwa) out += "a";
    } else if (signs[ch] !== undefined) {
      out += signs[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

export function transliterate(input: string): string {
  // ச after ஞ் is voiced ("அஞ்சலி" = Anjali), so map it to ஜ before transliterating
  if (/[஀-௿]/.test(input)) return transliterateAbugida(input.replaceAll("ஞ்ச", "ஞ்ஜ"), TAMIL_VOWELS, TAMIL_CONSONANTS, TAMIL_SIGNS, true);
  if (/[ऀ-ॿ]/.test(input)) return transliterateAbugida(input, DEVA_VOWELS, DEVA_CONSONANTS, DEVA_SIGNS, false);
  return input;
}

/**
 * Phonetic key: lowercase ASCII, collapse spelling variants common in
 * Indian-English romanisation (w/v, ee/i, oo/u, th/t, doubled letters, trailing 'h').
 */
export function phoneticKey(name: string): string {
  return transliterate(name)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .replace(/w/g, "v")
    .replace(/ph/g, "f")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/sh/g, "s")
    .replace(/z/g, "s")
    .replace(/ee|ii|ea/g, "i")
    .replace(/oo|ou/g, "u")
    .replace(/aa/g, "a")
    .replace(/y$/g, "i")
    .replace(/(.)\1+/g, "$1")
    .replace(/h\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Trigram Jaccard similarity (same idea as Postgres pg_trgm, usable in tests). */
export function trigramSimilarity(a: string, b: string): number {
  const grams = (s: string) => {
    const padded = `  ${s} `;
    const set = new Set<string>();
    for (let i = 0; i < padded.length - 2; i++) set.add(padded.slice(i, i + 3));
    return set;
  };
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}
