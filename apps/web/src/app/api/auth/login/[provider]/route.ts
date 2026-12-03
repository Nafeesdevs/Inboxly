import { NextResponse, type NextRequest } from "next/server";
import { buildAuthUrl, createPkce, isProviderConfigured } from "@inboxly/providers";
import { randomToken, env } from "@inboxly/shared";
import { setOAuthState } from "@/lib/session";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== "google" && provider !== "microsoft") return NextResponse.json({ error: "Unknown provider" }, { status: 404 });
  if (!isProviderConfigured(provider)) return NextResponse.redirect(new URL(`/login?error=${provider}_not_configured`, env().APP_URL));

  const { verifier, challenge } = createPkce();
  const state = randomToken(24);
  await setOAuthState({ state, verifier, purpose: "login", provider, inboxRead: false });
  return NextResponse.redirect(buildAuthUrl({ provider, purpose: "login", state, codeChallenge: challenge }));
}
