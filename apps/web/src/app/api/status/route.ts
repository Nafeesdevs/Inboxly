import { getStatus } from "@inboxly/core";
import { authed } from "@/lib/api";

export const GET = authed(async (_req, { user }) => getStatus(user.id));
