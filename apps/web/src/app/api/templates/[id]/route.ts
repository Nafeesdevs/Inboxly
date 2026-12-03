import { deleteTemplate, saveTemplate } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { TemplateInput } from "@/lib/schemas";

export const PATCH = authed<{ id: string }>(async (req, { user, params }) => {
  const body = await readJson(req, TemplateInput);
  return saveTemplate(user.id, body, params.id);
});

export const DELETE = authed<{ id: string }>(async (_req, { user, params }) => {
  await deleteTemplate(user.id, params.id);
  return { ok: true };
});
