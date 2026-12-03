import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify, SignJWT } from "jose";
import { getUserById } from "@inboxly/core";
import type { User } from "@inboxly/db";
import { env } from "@inboxly/shared";

const SESSION_COOKIE = "inboxly_session";
const OAUTH_COOKIE = "inboxly_oauth";
const SESSION_DAYS = 30;

const key = () => new TextEncoder().encode(env().SESSION_SECRET);
const secure = () => env().APP_URL.startsWith("https://");

/** Stateless signed session. `sv` must match users.session_version, so the kill switch logs out every device. */
export async function createSession(user: Pick<User, "id" | "sessionVersion">): Promise<void> {
  const token = await new SignJWT({ sv: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secure(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const user = await getUserById(payload.sub);
    if (!user || user.sessionVersion !== payload.sv) return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

// ── OAuth state (CSRF + PKCE verifier), short-lived signed cookie ──

export interface OAuthState {
  state: string;
  verifier: string;
  purpose: "login" | "mailbox";
  provider: "google" | "microsoft";
  inboxRead: boolean;
}

export async function setOAuthState(s: OAuthState): Promise<void> {
  const token = await new SignJWT({ ...s }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(key());
  (await cookies()).set(OAUTH_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/api", maxAge: 600 });
}

export async function consumeOAuthState(): Promise<OAuthState | null> {
  const jar = await cookies();
  const token = jar.get(OAUTH_COOKIE)?.value;
  jar.delete(OAUTH_COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload as unknown as OAuthState;
  } catch {
    return null;
  }
}
