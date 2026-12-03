import { getInboxSummary } from "@inboxly/core";
import { authed } from "@/lib/api";

const LANGS = new Set(["en", "ta-Latn", "ta", "hi-Latn", "hi", "ml", "te", "kn", "es", "fr", "de"]);

export const GET = authed(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const language = LANGS.has(sp.get("lang") ?? "") ? sp.get("lang")! : "en";
  const hours = Math.min(168, Math.max(1, Number(sp.get("hours") ?? 24)));
  return getInboxSummary(user.id, { language, hours, refresh: sp.get("refresh") === "1" });
});
