import { and, contacts, db, desc, editEvents, eq, inArray, sql, styleExamples, styleRules } from "@inboxly/db";
import { analyzeEdit, deriveRules, type EditAnalysis } from "./learn";
import { embedText } from "./embed";

const toVector = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(",")}]`;

export async function getStyleContext(userId: string, contactIds: string[], queryText: string): Promise<{ rules: string[]; examples: string[] }> {
  const rules = await db()
    .select({ ruleText: styleRules.ruleText })
    .from(styleRules)
    .where(and(eq(styleRules.userId, userId), eq(styleRules.active, true)))
    .orderBy(desc(styleRules.confidence))
    .limit(12);

  const vec = toVector(embedText(queryText));
  const preferContact = contactIds.length ? sql`(${styleExamples.contactId} IN ${contactIds}) DESC,` : sql``;
  const examples = await db()
    .select({ text: styleExamples.text })
    .from(styleExamples)
    .where(eq(styleExamples.userId, userId))
    .orderBy(sql`${preferContact} ${styleExamples.embedding} <=> ${vec}::vector`)
    .limit(3);

  return { rules: rules.map((r) => r.ruleText), examples: examples.map((e) => e.text.slice(0, 1500)) };
}

export async function storeStyleExample(userId: string, contactId: string | null, text: string): Promise<void> {
  await db().insert(styleExamples).values({ userId, contactId, text: text.slice(0, 4000), embedding: embedText(text) });
}

/** Called by the learn worker after a draft is sent. */
export async function learnFromSentDraft(opts: { userId: string; draftId: string; aiBody: string; finalBody: string }): Promise<EditAnalysis> {
  const a = analyzeEdit(opts.aiBody, opts.finalBody);
  await db().insert(editEvents).values({
    userId: opts.userId,
    draftId: opts.draftId,
    editDistancePct: a.editDistancePct,
    aiWords: a.aiWords,
    finalWords: a.finalWords,
    aiSignoff: a.aiSignoff,
    finalSignoff: a.finalSignoff,
    removedPhrases: a.removedPhrases,
    addedPhrases: a.addedPhrases,
  });

  const recent = await db().select().from(editEvents).where(eq(editEvents.userId, opts.userId)).orderBy(desc(editEvents.createdAt)).limit(50);
  const history: EditAnalysis[] = recent.map((e) => ({
    editDistancePct: e.editDistancePct,
    removedPhrases: e.removedPhrases,
    addedPhrases: e.addedPhrases,
    aiSignoff: e.aiSignoff,
    finalSignoff: e.finalSignoff,
    aiWords: e.aiWords,
    finalWords: e.finalWords,
  }));

  for (const r of deriveRules(history)) {
    await db()
      .insert(styleRules)
      .values({ userId: opts.userId, ruleText: r.ruleText, kind: r.kind, evidenceCount: r.evidenceCount, confidence: r.confidence })
      .onConflictDoUpdate({
        target: [styleRules.userId, styleRules.ruleText],
        set: { evidenceCount: r.evidenceCount, confidence: r.confidence, updatedAt: new Date() },
      });
  }
  return a;
}

export async function bumpContactStats(userId: string, contactIds: string[]): Promise<void> {
  if (!contactIds.length) return;
  await db()
    .update(contacts)
    .set({ sendCount: sql`${contacts.sendCount} + 1`, lastSentAt: new Date() })
    .where(and(eq(contacts.userId, userId), inArray(contacts.id, contactIds)));
}
