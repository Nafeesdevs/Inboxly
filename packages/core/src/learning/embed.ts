import { createHash } from "node:crypto";

/**
 * Local "hashing trick" embedding (256 dims, unigrams + bigrams, L2-normalised).
 * Good enough to retrieve "emails I wrote to Justin that look like this one" from
 * pgvector, with zero external API calls and no extra cost. Swap for a real embedding
 * model (e.g. Voyage) by changing this one function and the vector dimension.
 */
export const EMBEDDING_DIMS = 256;

function bucket(token: string): { index: number; sign: number } {
  const h = createHash("md5").update(token).digest();
  return { index: h.readUInt16LE(0) % EMBEDDING_DIMS, sign: (h[2]! & 1) === 0 ? 1 : -1 };
}

export function embedText(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIMS).fill(0);
  const toks = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (let i = 0; i < toks.length; i++) {
    const uni = bucket(toks[i]!);
    v[uni.index]! += uni.sign;
    if (i + 1 < toks.length) {
      const bi = bucket(`${toks[i]} ${toks[i + 1]}`);
      v[bi.index]! += bi.sign * 0.5;
    }
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

export function cosine(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * (b[i] ?? 0);
  return s;
}
