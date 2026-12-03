import { NextResponse, type NextRequest } from "next/server";
import { saveMailbox, syncContacts } from "@inboxly/core";
import { exchangeCode, fetchProfile } from "@inboxly/providers";
import { logger, safeEqual, env } from "@inboxly/shared";
import { consumeOAuthState, getCurrentUser } from "@/lib/session";

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", env().APP_URL));
  const fail = (code: string) => NextResponse.redirect(new URL(`/app/settings?error=${code}`, env().APP_URL));

  const saved = await consumeOAuthState();
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return fail("access_denied");
  if (!saved || saved.purpose !== "mailbox" || saved.provider !== provider || !code || !safeEqual(saved.state, url.searchParams.get("state") ?? "")) {
    return fail("invalid_state");
  }

  try {
    const tokens = await exchangeCode({ provider: saved.provider, purpose: "mailbox", code, codeVerifier: saved.verifier });
    if (!tokens.refreshToken) logger.warn({ provider }, "no refresh token returned; scheduled sends will need a reconnect");
    const profile = await fetchProfile(saved.provider, tokens.accessToken);
    const mailbox = await saveMailbox({ userId: user.id, provider: saved.provider, address: profile.email, tokens });
    // Contacts power deterministic recipient matching. Best effort — the user can re-sync later.
    await syncContacts(mailbox).catch((err) => logger.warn({ err: (err as Error).message }, "contact sync failed"));
    return NextResponse.redirect(new URL("/app/settings?connected=1", env().APP_URL));
  } catch (err) {
    logger.error({ err: (err as Error).message }, "mailbox callback failed");
    return fail("connect_failed");
  }
}
