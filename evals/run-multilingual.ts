/**
 * pnpm eval:multilingual                      (uses LLM_PROVIDER from env: mock or anthropic)
 * pnpm eval:multilingual -- --min=0.9         (exit 1 if overall case accuracy < 90%)
 * Writes evals/results/multilingual-<provider>.json and prints a per-language table.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { getLlm } from "@inboxly/llm";
import { CASES, type EvalCase } from "./multilingual/cases";
import { pct, runInMemory, TZ } from "./lib";

type Dim = "language" | "recipients" | "ask" | "date" | "intent" | "schedule" | "followUp" | "outputLanguage";

async function scoreCase(c: EvalCase) {
  const llm = getLlm();
  const r = await runInMemory(llm, { command: c.command });
  const dims: Partial<Record<Dim, boolean>> = {};
  const notes: string[] = [];

  dims.language = r.language.language === c.lang;
  if (!dims.language) notes.push(`language ${r.language.language}`);

  if (c.expect.recipients) {
    const got = r.recipients.map((x) => x.email);
    dims.recipients = c.expect.recipients.every((e) => got.includes(e)) && got.every((g) => c.expect.recipients!.includes(g));
    if (!dims.recipients) notes.push(`recipients [${got.join(", ")}] pending [${r.pending.map((p) => p.mention).join(", ")}]`);
  }
  if (c.expect.ask) {
    const fields = r.questions.map((q) => q.field);
    const recipientAsked = r.pending.length > 0;
    dims.ask = c.expect.ask.every((f) => (f === "recipient" ? recipientAsked : fields.includes(f)));
    if (!dims.ask) notes.push(`asked [${fields.join(", ")}${recipientAsked ? ", recipient" : ""}]`);
  } else {
    // Asking an unnecessary question is also a failure (annoying users is a cost) — including
    // "who is X?" for a word that was never a person.
    const unexpected = [...r.questions.map((q) => q.field), ...r.pending.map((p) => `recipient:${p.mention}`)];
    if (unexpected.length) {
      dims.ask = false;
      notes.push(`unexpected questions [${unexpected.join(", ")}]`);
    }
  }
  if (c.expect.ask && !c.expect.ask.includes("recipient") && r.pending.length) {
    dims.ask = false;
    notes.push(`unexpected recipient questions [${r.pending.map((p) => p.mention).join(", ")}]`);
  }
  if (c.expect.date) {
    dims.date = r.plan.dateIso === c.expect.date;
    if (!dims.date) notes.push(`date ${r.plan.dateIso}`);
  }
  if (c.expect.intent) {
    const text = `${r.plan.subjectHint} ${r.plan.bodyPoints.join(" ")}`;
    dims.intent = new RegExp(c.expect.intent, "i").test(text);
    if (!dims.intent) notes.push(`intent "${text.slice(0, 80)}"`);
  }
  if (c.expect.sendAtLocal) {
    const local = r.plan.sendAtIso
      ? new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(r.plan.sendAtIso))
      : null;
    dims.schedule = local === c.expect.sendAtLocal;
    if (!dims.schedule) notes.push(`sendAt ${local}`);
  }
  if (c.expect.followUpDays !== undefined) {
    dims.followUp = r.plan.followUpDays === c.expect.followUpDays;
    if (!dims.followUp) notes.push(`followUp ${r.plan.followUpDays}`);
  }
  if (c.expect.outputLanguage) {
    dims.outputLanguage = r.plan.outputLanguage === c.expect.outputLanguage;
    if (!dims.outputLanguage) notes.push(`output ${r.plan.outputLanguage}`);
  }

  const pass = Object.values(dims).every(Boolean);
  return { id: c.id, lang: c.lang, command: c.command, pass, dims, notes };
}

async function main() {
  const provider = getLlm().name;
  const minArg = process.argv.find((a) => a.startsWith("--min="));
  const results = [];
  for (const c of CASES) results.push(await scoreCase(c));

  const langs = [...new Set(CASES.map((c) => c.lang))];
  const dimNames: Dim[] = ["language", "recipients", "ask", "date", "intent", "schedule", "followUp", "outputLanguage"];

  console.log(`\nMultilingual eval — provider: ${provider} — ${CASES.length} commands\n`);
  console.log(`${"language".padEnd(10)} ${"cases".padStart(5)} ${"all-pass".padStart(9)}  ` + dimNames.map((d) => d.padStart(10)).join(" "));
  const table: Record<string, Record<string, string>> = {};
  for (const lang of [...langs, "ALL"]) {
    const rs = lang === "ALL" ? results : results.filter((r) => r.lang === lang);
    const row: Record<string, string> = { cases: String(rs.length), allPass: pct(rs.filter((r) => r.pass).length, rs.length) };
    for (const d of dimNames) {
      const scored = rs.filter((r) => r.dims[d] !== undefined);
      row[d] = pct(scored.filter((r) => r.dims[d]).length, scored.length);
    }
    table[lang] = row;
    console.log(`${lang.padEnd(10)} ${row.cases!.padStart(5)} ${row.allPass!.padStart(9)}  ` + dimNames.map((d) => row[d]!.padStart(10)).join(" "));
  }

  const failures = results.filter((r) => !r.pass);
  if (failures.length) {
    console.log(`\nFailures (${failures.length}):`);
    for (const f of failures) console.log(`  ✗ ${f.id.padEnd(11)} ${f.command}\n      → ${f.notes.join(" · ")}`);
  }

  mkdirSync("evals/results", { recursive: true });
  writeFileSync(`evals/results/multilingual-${provider}.json`, JSON.stringify({ provider, ranAt: new Date().toISOString(), table, results }, null, 2));
  console.log(`\nSaved evals/results/multilingual-${provider}.json`);

  const overall = results.filter((r) => r.pass).length / results.length;
  if (minArg && overall < Number(minArg.split("=")[1])) {
    console.error(`\nOverall ${pct(overall, 1)} is below ${minArg}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
