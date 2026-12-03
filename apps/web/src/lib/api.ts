import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { UserFacingError } from "@inboxly/core";
import type { User } from "@inboxly/db";
import { env, logger } from "@inboxly/shared";
import { getCurrentUser } from "./session";

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps every API route:
 *  - authentication (session cookie + session version)
 *  - CSRF defence for mutations (Origin must match APP_URL; cookie is SameSite=Lax)
 *  - Zod validation errors → 400, UserFacingError → its status, everything else → 500 (logged, never leaked)
 */
export function authed<P = Record<string, never>>(handler: (req: NextRequest, ctx: { user: User; params: P }) => Promise<unknown>) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        const origin = req.headers.get("origin");
        if (origin && new URL(origin).host !== new URL(env().APP_URL).host && new URL(origin).host !== req.nextUrl.host) {
          return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
        }
      }
      const user = await getCurrentUser();
      if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
      const result = await handler(req, { user, params: await ctx.params });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof z.ZodError) {
    return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input", issues: err.issues }, { status: 400 });
  }
  if (err instanceof UserFacingError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  // AI provider down / busy / misconfigured: tell the user plainly (see LlmUnavailableError).
  if (err instanceof Error && err.name === "LlmUnavailableError") {
    logger.warn({ msg: err.message }, "ai unavailable");
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
  logger.error({ err: err instanceof Error ? { message: err.message, stack: err.stack } : err }, "api error");
  return NextResponse.json({ error: "Something went wrong. It's been logged." }, { status: 500 });
}

export async function readJson<S extends z.ZodTypeAny>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  const body = await req.json().catch(() => {
    throw new UserFacingError("Request body must be JSON");
  });
  return schema.parse(body);
}
