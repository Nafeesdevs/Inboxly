import type { PlanOutput } from "@inboxly/llm";

/**
 * Picks file content according to the plan, in CODE. "First 10 lines" means exactly
 * the first 10 non-empty lines — not whatever the model thinks they are.
 */
export function selectFileContent(opts: {
  mode: PlanOutput["fileInstruction"]["mode"];
  n: number | null;
  extractedText: string;
  summary: string;
  keyFacts: { label: string; value: string }[];
}): string | null {
  const lines = opts.extractedText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  const n = Math.max(1, Math.min(opts.n ?? 10, 200));

  switch (opts.mode) {
    case "first_n_lines":
      return lines.slice(0, n).join("\n");
    case "summary_n_lines": {
      // The Drafter condenses this to n lines; we hand it the Reader's summary + facts, never raw text.
      const facts = opts.keyFacts.map((f) => `${f.label}: ${f.value}`);
      const sentences = opts.summary.split(/(?<=[.!?])\s+/).filter(Boolean);
      return [...sentences, ...facts].slice(0, n).join("\n");
    }
    case "full":
      return lines.slice(0, 200).join("\n");
    default:
      return null;
  }
}
