import { getInsights } from "@inboxly/core";
import { authed } from "@/lib/api";

export const GET = authed(async (_req, { user }) => getInsights(user.id));
