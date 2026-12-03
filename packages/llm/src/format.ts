/**
 * Layout safety net for model-written email bodies. Some models (notably small/fast ones)
 * occasionally return a whole email on one line. This puts the greeting, paragraphs and
 * sign-off on their own lines. It only changes whitespace — never words — so Fact-Lock
 * results are unaffected.
 */

const GREETING = /^((?:dear|hi|hello|hey|good (?:morning|afternoon|evening)|respected)\b[^,\n!]{0,60}[,!])\s+/i;
const SIGNOFF =
  /\s+((?:best regards|kind regards|warm regards|regards|best wishes|best|thanks and regards|thanks & regards|many thanks|thanks|thank you|sincerely|yours sincerely|yours faithfully|cheers|warmly),)\s*/i;

export function formatEmailBody(body: string): string {
  let text = body.replace(/\r\n?/g, "\n").trim();
  if (!text) return text;

  // Already laid out by the model: just tidy excess blank lines.
  if (text.includes("\n")) return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");

  // 1) Greeting on its own line.
  const g = text.match(GREETING);
  let greeting = "";
  if (g) {
    greeting = g[1]!;
    text = text.slice(g[0].length);
  }

  // 2) Sign-off (last occurrence near the end) and the name/signature after it.
  let closing = "";
  const tailStart = Math.max(0, text.length - 120);
  const tail = text.slice(tailStart);
  const matches = [...tail.matchAll(new RegExp(SIGNOFF.source, "gi"))];
  const last = matches[matches.length - 1];
  if (last && last.index !== undefined) {
    const signoff = last[1]!;
    const name = tail.slice(last.index + last[0].length).trim();
    // Only treat it as a sign-off if what follows is short (a name / signature), not a sentence.
    if (name.length <= 60 && !/[.!?]\s+\S/.test(name)) {
      closing = name ? `${signoff}\n${name}` : signoff;
      text = text.slice(0, tailStart + last.index).trim();
    }
  }

  // 3) Body paragraphs: break after sentences into paragraphs of ~2 sentences.
  const sentences = text.match(/[^.!?]+[.!?]+(?:["')\]]+)?|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) paragraphs.push(sentences.slice(i, i + 2).join(" "));

  return [greeting, paragraphs.join("\n\n"), closing].filter(Boolean).join("\n\n");
}
