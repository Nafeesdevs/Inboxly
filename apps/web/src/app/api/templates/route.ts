import { describeSchedule, listTemplates, PRESET_TEMPLATES, saveTemplate } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { TemplateInput } from "@/lib/schemas";

export const GET = authed(async (_req, { user }) => {
  const rows = await listTemplates(user.id);
  return {
    templates: rows.map((t) => ({
      id: t.id,
      name: t.name,
      command: t.command,
      scheduleKind: t.scheduleKind,
      scheduleTime: t.scheduleTime,
      scheduleWeekday: t.scheduleWeekday,
      enabled: t.enabled,
      schedule: describeSchedule(t.scheduleKind, t.scheduleTime, t.scheduleWeekday),
      nextRunAt: t.nextRunAt?.toISOString() ?? null,
      lastRunAt: t.lastRunAt?.toISOString() ?? null,
      runCount: t.runCount,
    })),
    presets: PRESET_TEMPLATES,
  };
});

export const POST = authed(async (req, { user }) => {
  const body = await readJson(req, TemplateInput);
  return saveTemplate(user.id, body);
});
