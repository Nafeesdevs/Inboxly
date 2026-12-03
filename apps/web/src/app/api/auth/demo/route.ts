import { NextResponse, type NextRequest } from "next/server";
import { createDemoAccount } from "@inboxly/core";
import { env } from "@inboxly/shared";
import { toErrorResponse } from "@/lib/api";
import { createSession } from "@/lib/session";

/** "Try the demo": a throwaway account with a sandbox mailbox. Nothing is ever really sent. */
export async function POST(req: NextRequest) {
  if (!env().DEMO_MODE) return NextResponse.json({ error: "Demo mode is disabled" }, { status: 404 });
  try {
    const user = await createDemoAccount();
    await createSession(user);
    return NextResponse.redirect(new URL("/app", env().APP_URL), { status: 303 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
