import { z } from "zod";
import { updateUserSettings, UserFacingError } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";

const Body = z.object({
  name: z.string().min(1).max(120).optional(),
  timezone: z.string().max(60).optional(),
  defaultOutputLanguage: z.string().min(2).max(12).optional(),
  signature: z.string().max(500).nullable().optional(),
});

export const PATCH = authed(async (req, { user }) => {
  const body = await readJson(req, Body);
  try {
    const u = await updateUserSettings(user.id, body);
    return { name: u.name, timezone: u.timezone, defaultOutputLanguage: u.defaultOutputLanguage, signature: u.signature };
  } catch (err) {
    if (err instanceof Error && err.message === "Unknown timezone") throw new UserFacingError(err.message);
    throw err;
  }
});
