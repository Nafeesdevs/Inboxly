import { createHash } from "node:crypto";
import { env, randomToken, type ProviderId } from "@inboxly/shared";
import { ProviderError, type TokenSet } from "./types";

/**
 * Two separate OAuth purposes:
 *  - "login":   identity only (openid email profile). Signs the user into Inboxly.
 *  - "mailbox": mail scopes. Connects a mailbox Inboxly may send from.
 * Keeping them separate lets one user connect several mailboxes, add scopes later,
 * and disconnect a mailbox without logging out.
 *
 * Scope choice is deliberate: gmail.send is a *sensitive* scope (no CASA security
 * assessment). Inbox-reading scopes are *restricted* and opt-in via INBOX_READ=true.
 */
export type OAuthPurpose = "login" | "mailbox";

interface ProviderOAuthConfig {
  authUrl: string;
  tokenUrl: string;
  scopes: Record<OAuthPurpose, string[]>;
  optionalReadScopes: string[];
  extraAuthParams: Record<string, string>;
}

export type OAuthProviderId = Exclude<ProviderId, "demo">;

export const OAUTH: Record<OAuthProviderId, ProviderOAuthConfig> = {
  google: {
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: {
      login: ["openid", "email", "profile"],
      mailbox: [
        "openid",
        "email",
        "https://www.googleapis.com/auth/gmail.send",
        "https://www.googleapis.com/auth/contacts.readonly",
        "https://www.googleapis.com/auth/contacts.other.readonly",
      ],
    },
    // Restricted: requires Google verification + CASA beyond 100 test users.
    optionalReadScopes: ["https://www.googleapis.com/auth/gmail.readonly"],
    // offline + consent are required for Google to return a refresh token
    extraAuthParams: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" },
  },
  microsoft: {
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scopes: {
      login: ["openid", "email", "profile", "User.Read"],
      // offline_access is what makes Microsoft return a refresh token
      mailbox: ["openid", "email", "offline_access", "User.Read", "Mail.Send", "Mail.ReadWrite", "Contacts.Read", "People.Read"],
    },
    optionalReadScopes: ["Mail.Read"],
    extraAuthParams: { prompt: "select_account" },
  },
};

function credentials(provider: OAuthProviderId): { clientId: string; clientSecret: string } {
  const e = env();
  const clientId = provider === "google" ? e.GOOGLE_CLIENT_ID : e.MICROSOFT_CLIENT_ID;
  const clientSecret = provider === "google" ? e.GOOGLE_CLIENT_SECRET : e.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error(`${provider} OAuth is not configured (set client id/secret in .env)`);
  return { clientId, clientSecret };
}

export function isProviderConfigured(provider: OAuthProviderId): boolean {
  try {
    credentials(provider);
    return true;
  } catch {
    return false;
  }
}

export function redirectUri(provider: OAuthProviderId, purpose: OAuthPurpose): string {
  const base = env().APP_URL.replace(/\/$/, "");
  return purpose === "login" ? `${base}/api/auth/callback/${provider}` : `${base}/api/mailboxes/callback/${provider}`;
}

export function createPkce(): { verifier: string; challenge: string } {
  const verifier = randomToken(48);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function buildAuthUrl(opts: {
  provider: OAuthProviderId;
  purpose: OAuthPurpose;
  state: string;
  codeChallenge: string;
  loginHint?: string;
  includeInboxRead?: boolean;
}): string {
  const cfg = OAUTH[opts.provider];
  const { clientId } = credentials(opts.provider);
  const scopes = [...cfg.scopes[opts.purpose], ...(opts.purpose === "mailbox" && opts.includeInboxRead ? cfg.optionalReadScopes : [])];
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(opts.provider, opts.purpose),
    response_type: "code",
    scope: scopes.join(" "),
    state: opts.state,
    code_challenge: opts.codeChallenge,
    code_challenge_method: "S256",
    ...(opts.purpose === "mailbox" ? cfg.extraAuthParams : {}),
    ...(opts.loginHint ? { login_hint: opts.loginHint } : {}),
  });
  return `${cfg.authUrl}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
}

async function tokenRequest(provider: OAuthProviderId, body: Record<string, string>): Promise<TokenResponse> {
  const { clientId, clientSecret } = credentials(provider);
  const res = await fetch(OAUTH[provider].tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...body }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse & { error?: string; error_description?: string };
  if (!res.ok) {
    const kind = json.error === "invalid_grant" ? "auth" : res.status >= 500 ? "retryable" : "permanent";
    throw new ProviderError(`Token request failed: ${json.error ?? res.status} ${json.error_description ?? ""}`.trim(), kind, res.status);
  }
  return json;
}

function toTokenSet(t: TokenResponse, previousRefresh: string | null = null): TokenSet {
  return {
    accessToken: t.access_token,
    // Google omits refresh_token on refresh; keep the old one.
    refreshToken: t.refresh_token ?? previousRefresh,
    expiresAt: t.expires_in ? new Date(Date.now() + t.expires_in * 1000) : null,
    scopes: t.scope ? t.scope.split(/\s+/) : [],
  };
}

export async function exchangeCode(opts: {
  provider: OAuthProviderId;
  purpose: OAuthPurpose;
  code: string;
  codeVerifier: string;
}): Promise<TokenSet & { idToken: string | null }> {
  const t = await tokenRequest(opts.provider, {
    grant_type: "authorization_code",
    code: opts.code,
    redirect_uri: redirectUri(opts.provider, opts.purpose),
    code_verifier: opts.codeVerifier,
  });
  return { ...toTokenSet(t), idToken: t.id_token ?? null };
}

export async function refreshAccessToken(provider: OAuthProviderId, refreshToken: string): Promise<TokenSet> {
  const t = await tokenRequest(provider, { grant_type: "refresh_token", refresh_token: refreshToken });
  return toTokenSet(t, refreshToken);
}

export interface ProviderProfile {
  subject: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export async function fetchProfile(provider: OAuthProviderId, accessToken: string): Promise<ProviderProfile> {
  const url = provider === "google" ? "https://openidconnect.googleapis.com/v1/userinfo" : "https://graph.microsoft.com/oidc/userinfo";
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new ProviderError(`Could not read profile (${res.status})`, "permanent", res.status);
  const p = (await res.json()) as { sub: string; email?: string; name?: string; picture?: string; preferred_username?: string };
  let email = p.email ?? p.preferred_username ?? "";
  if (!email && provider === "microsoft") {
    const me = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const j = (await me.json()) as { mail?: string; userPrincipalName?: string };
    email = j.mail ?? j.userPrincipalName ?? "";
  }
  if (!email) throw new ProviderError("Provider did not return an email address", "permanent");
  return { subject: p.sub, email: email.toLowerCase(), name: p.name ?? null, avatarUrl: p.picture ?? null };
}

/**
 * Kill switch support. Google supports token revocation. Microsoft has no per-app
 * delegated-token revoke endpoint; we delete tokens locally and link the user to
 * https://account.live.com/consent/Manage (personal) or myapps.microsoft.com (work).
 */
export async function revokeToken(provider: ProviderId, token: string): Promise<{ revokedAtProvider: boolean }> {
  if (provider === "demo") return { revokedAtProvider: true };
  if (provider === "google") {
    const res = await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    return { revokedAtProvider: res.ok };
  }
  return { revokedAtProvider: false };
}
