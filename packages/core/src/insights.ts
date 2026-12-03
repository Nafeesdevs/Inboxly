import { and, claims, commands, db, desc, drafts, editEvents, eq, firewallDecisions, mailboxAccounts, notifications, outbox, sql, styleRules } from "@inboxly/db";
import { getLlm } from "@inboxly/llm";
import { getQueue, QUEUES } from "./queue";

export async function getInsights(userId: string) {
  const weekly = await db()
    .select({
      week: sql<string>`to_char(date_trunc('week', ${editEvents.createdAt}), 'YYYY-MM-DD')`,
      avgEdit: sql<number>`round(avg(${editEvents.editDistancePct})::numeric, 1)::float`,
      emails: sql<number>`count(*)::int`,
    })
    .from(editEvents)
    .where(eq(editEvents.userId, userId))
    .groupBy(sql`date_trunc('week', ${editEvents.createdAt})`)
    .orderBy(sql`date_trunc('week', ${editEvents.createdAt})`)
    .limit(12);

  const [sent] = await db().select({ n: sql<number>`count(*)::int` }).from(drafts).where(and(eq(drafts.userId, userId), eq(drafts.state, "SENT")));
  const [caught] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(claims)
    .innerJoin(drafts, eq(drafts.id, claims.draftId))
    .where(and(eq(drafts.userId, userId), eq(claims.verified, false)));
  const [blocked] = await db()
    .select({ n: sql<number>`count(distinct ${firewallDecisions.draftId})::int` })
    .from(firewallDecisions)
    .innerJoin(drafts, eq(drafts.id, firewallDecisions.draftId))
    .where(and(eq(drafts.userId, userId), eq(firewallDecisions.severity, "block")));
  const languages = await db()
    .select({ language: commands.detectedLanguage, n: sql<number>`count(*)::int` })
    .from(commands)
    .where(eq(commands.userId, userId))
    .groupBy(commands.detectedLanguage)
    .orderBy(desc(sql`count(*)`));
  const rules = await db().select().from(styleRules).where(eq(styleRules.userId, userId)).orderBy(desc(styleRules.confidence));

  return {
    weeklyEditRate: weekly,
    totals: { sent: sent?.n ?? 0, unsupportedClaimsCaught: caught?.n ?? 0, draftsBlockedByFirewall: blocked?.n ?? 0 },
    languages: languages.map((l) => ({ language: l.language ?? "unknown", count: l.n })),
    styleRules: rules.map((r) => ({ id: r.id, ruleText: r.ruleText, kind: r.kind, evidenceCount: r.evidenceCount, confidence: r.confidence, active: r.active })),
  };
}

/** "No silent failures" status page. */
export async function getStatus(userId: string) {
  const mailboxes = await db()
    .select({
      id: mailboxAccounts.id,
      provider: mailboxAccounts.provider,
      address: mailboxAccounts.address,
      status: mailboxAccounts.status,
      lastSyncAt: mailboxAccounts.lastSyncAt,
      lastError: mailboxAccounts.lastError,
      tokenExpiresAt: mailboxAccounts.tokenExpiresAt,
      scopes: mailboxAccounts.scopes,
    })
    .from(mailboxAccounts)
    .where(eq(mailboxAccounts.userId, userId));

  const outboxCounts = await db()
    .select({ status: outbox.status, n: sql<number>`count(*)::int` })
    .from(outbox)
    .innerJoin(drafts, eq(drafts.id, outbox.draftId))
    .where(eq(drafts.userId, userId))
    .groupBy(outbox.status);

  const [unread] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} IS NULL`));

  let queue: Record<string, number> | null = null;
  try {
    queue = await getQueue(QUEUES.send).getJobCounts("waiting", "delayed", "active", "failed");
  } catch {
    queue = null; // Redis unreachable — reported as such
  }

  let database = true;
  try {
    await db().execute(sql`select 1`);
  } catch {
    database = false;
  }

  return {
    services: { database, queue: queue !== null, llm: getLlm().name },
    mailboxes: mailboxes.map((m) => ({ ...m, canReadInbox: m.scopes.some((s) => /gmail\.readonly|Mail\.Read$/i.test(s)) })),
    outbox: Object.fromEntries(outboxCounts.map((o) => [o.status, o.n])),
    sendQueue: queue,
    unreadNotifications: unread?.n ?? 0,
  };
}
