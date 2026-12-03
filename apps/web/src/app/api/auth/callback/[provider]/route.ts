import { NextResponse, type NextRequest } from "next/server";
import { getDefaultMailbox, upsertUserFromLogin } from "@inboxly/core";
import { exchangeCode, fetchProfile } from "@inboxly/providers";
import { logger, safeEqual, env } from "@inboxly/shared";
import { consumeOAuthState, createSession } from "@/lib/session";

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = req.nextUrl;
  const fail = (code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, env().APP_URL));

  const saved = await consumeOAuthState();
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return fail("access_denied");
  if (!saved || saved.purpose !== "login" || saved.provider !== provider || !code || !safeEqual(saved.state, state)) return fail("invalid_state");

  try {
    const tokens = await exchangeCode({ provider: saved.provider, purpose: "login", code, codeVerifier: saved.verifier });
    const profile = await fetchProfile(saved.provider, tokens.accessToken);
    const user = await upsertUserFromLogin(saved.provider, profile);
    await createSession(user);
    const mailbox = await getDefaultMailbox(user.id);
    return NextResponse.redirect(new URL(mailbox ? "/app" : "/app/settings?welcome=1", env().APP_URL));
  } catch (err) {
    logger.error({ err: (err as Error).message }, "login callback failed");
    return fail("login_failed");
  }
}
