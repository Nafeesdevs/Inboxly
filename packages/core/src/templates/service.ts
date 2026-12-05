import { and, db, desc, drafts, eq, lte, templates, users, type Template } from "@inboxly/db";
import { logger } from "@inboxly/shared";
import { audit, notify } from "../audit";
import { processCommand, UserFacingError, type PipelineResult } from "../pipeline/run";
import { computeNextRun, expandTemplate, type ScheduleKind } from "./schedule";

export interface TemplateInput {
  name: string;
  command: string;
  scheduleKind: ScheduleKind;
  scheduleTime: string | null;
  scheduleWeekday: number | null;
  enabled: boolean;
}

async function tzFor(userId: string): Promise<string> {
  const [u] = await db().select({ tz: users.timezone }).from(users).where(eq(users.id, userId));
  return u?.tz ?? "Asia/Kolkata";
}

function validate(input: TemplateInput) {
  if (!input.name.trim()) throw new UserFacingError("Give the template a name.");
  if (!input.command.trim()) throw new UserFacingError("Write the command this template should run.");
  if (input.scheduleKind !== "none" && !/^\d{2}:\d{2}$/.test(input.scheduleTime ?? "")) throw new UserFacingError("Pick a time like 18:00.");
}

export async function listTemplates(userId: string): Promise<Template[]> {
  return db().select().from(templates).where(eq(templates.userId, userId)).orderBy(desc(templates.createdAt));
}

export async function saveTemplate(userId: string, input: TemplateInput, id?: string): Promise<Template> {
  validate(input);
  const tz = await tzFor(userId);
  const nextRunAt = input.enabled ? computeNextRun({ kind: input.scheduleKind, time: input.scheduleTime, weekday: input.scheduleWeekday, timezone: tz, after: new Date() }) : null;
  const values = {
    name: input.name.trim().slice(0, 80),
    command: input.command.trim().slice(0, 2000),
    scheduleKind: input.scheduleKind,
    scheduleTime: input.scheduleKind === "none" ? null : input.scheduleTime,
    scheduleWeekday: input.scheduleKind === "weekly" ? (input.scheduleWeekday ?? 5) : null,
    enabled: input.enabled,
    nextRunAt,
  };
  if (id) {
    const [row] = await db()
      .update(templates)
      .set(values)
      .where(and(eq(templates.id, id), eq(templates.userId, userId)))
      .returning();
    if (!row) throw new UserFacingError("Template not found", 404);
    return row;
  }
  const count = (await listTemplates(userId)).length;
  if (count >= 50) throw new UserFacingError("You can have up to 50 templates.");
  const [row] = await db()
    .insert(templates)
    .values({ userId, ...values })
    .returning();
  return row!;
}

export async function deleteTemplate(userId: string, id: string): Promise<void> {
  await db()
    .delete(templates)
    .where(and(eq(templates.id, id), eq(templates.userId, userId)));
}

/**
 * Runs a template through the normal pipeline. The result is always a DRAFT waiting for review —
 * scheduled templates never send on their own.
 */
export async function runTemplate(userId: string, id: string, opts: { scheduled?: boolean; now?: Date } = {}): Promise<PipelineResult> {
  const [t] = await db()
    .select()
    .from(templates)
    .where(and(eq(templates.id, id), eq(templates.userId, userId)));
  if (!t) throw new UserFacingError("Template not found", 404);
  const now = opts.now ?? new Date();
  const tz = await tzFor(userId);
  const result = await processCommand({ userId, text: expandTemplate(t.command, now, tz), now });
  await db().update(drafts).set({ templateId: t.id }).where(eq(drafts.id, result.draftId));
  await db()
    .update(templates)
    .set({
      lastRunAt: now,
      runCount: t.runCount + 1,
      nextRunAt: t.enabled ? computeNextRun({ kind: t.scheduleKind, time: t.scheduleTime, weekday: t.scheduleWeekday, timezone: tz, after: now }) : null,
    })
    .where(eq(templates.id, t.id));
  if (opts.scheduled) {
    await notify({
      userId,
      kind: "info",
      title: `Draft ready: ${t.name}`,
      body: result.state === "NEEDS_CLARIFICATION" ? "It needs a quick answer before it's ready." : "Review it, add anything you like, then send.",
      link: `/app/drafts/${result.draftId}`,
    });
  }
  await audit({ userId, actor: opts.scheduled ? "worker" : "user", action: "template.run", entityType: "template", entityId: t.id, data: { draftId: result.draftId } });
  return result;
}

/** Called every minute by the worker. Each due template becomes a draft. */
export async function runDueTemplates(now = new Date()): Promise<number> {
  const due = await db()
    .select()
    .from(templates)
    .where(and(eq(templates.enabled, true), lte(templates.nextRunAt, now)))
    .limit(100);
  let ran = 0;
  for (const t of due) {
    // Claim it first by moving next_run_at forward, so two workers can't both run it.
    const tz = await tzFor(t.userId);
    const next = computeNextRun({ kind: t.scheduleKind, time: t.scheduleTime, weekday: t.scheduleWeekday, timezone: tz, after: now });
    const claimed = await db()
      .update(templates)
      .set({ nextRunAt: next })
      .where(and(eq(templates.id, t.id), eq(templates.nextRunAt, t.nextRunAt!)))
      .returning();
    if (!claimed.length) continue;
    // Demo accounts show their schedule but never run it, so visitors don't use up the AI quota.
    const [owner] = await db().select({ authProvider: users.authProvider }).from(users).where(eq(users.id, t.userId));
    if (owner?.authProvider === "demo") continue;
    try {
      await runTemplate(t.userId, t.id, { scheduled: true, now });
      ran++;
    } catch (err) {
      logger.warn({ templateId: t.id, err: (err as Error).message }, "scheduled template failed");
      await notify({ userId: t.userId, kind: "send_failed", title: `Couldn't prepare: ${t.name}`, body: (err as Error).message.slice(0, 200), link: "/app/templates" });
    }
  }
  return ran;
}
