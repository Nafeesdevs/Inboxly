import { z } from "zod";
import { deleteAccountEverything, UserFacingError } from "@inboxly/core";
import { authed, readJson } from "@/lib/api";
import { destroySession } from "@/lib/session";

/** KILL SWITCH. Requires typing the account email to confirm. Returns a deletion receipt. */
export const DELETE = authed(async (req, { user }) => {
  const { confirmEmail } = await readJson(req, z.object({ confirmEmail: z.string() }));
  if (confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
    throw new UserFacingError("Type your account email exactly to confirm.");
  }
  const receipt = await deleteAccountEverything(user.id);
  await destroySession();
  return receipt;
});
