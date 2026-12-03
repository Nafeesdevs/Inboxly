import { NextResponse, type NextRequest } from "next/server";
import { buildAuthUrl, createPkce, isProviderConfigured } from "@inboxly/providers";
import { randomToken, env } from "@inboxly/shared";
import { getCurrentUser, setOAuthState } from "@/lib/session";

/** Starts the mailbox-connection OAuth flow (mail scopes). ?inboxRead=1 opts into reading replies. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", env().APP_URL));
  const { provider } = await params;
  if (provider !== "google" && provider !== "microsoft") return NextResponse.json({ error: "Unknown provider" }, { status: 404 });
  if (!isProviderConfigured(provider)) return NextResponse.redirect(new URL(`/app/settings?error=${provider}_not_configured`, env().APP_URL));

  const inboxRead = req.nextUrl.searchParams.get("inboxRead") === "1";
  const { verifier, challenge } = createPkce();
  const state = randomToken(24);
  await setOAuthState({ state, verifier, purpose: "mailbox", provider, inboxRead });
  return NextResponse.redirect(
    buildAuthUrl({ provider, purpose: "mailbox", state, codeChallenge: challenge, loginHint: user.email, includeInboxRead: inboxRead }),
  );
}
