import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { contactMessages, db, eq, gte, and, sql } from "@inboxly/db";
import { sha256 } from "@inboxly/shared";
import { toErrorResponse } from "@/lib/api";

const Body = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(100),
  email: z.email("Please enter a valid email"),
  topic: z.enum(["question", "feedback", "bug", "partnership", "other"]).default("question"),
  message: z.string().trim().min(10, "Please write at least a sentence").max(4000),
  website: z.string().max(0).optional(), // honeypot: bots fill hidden fields
});

/** Public contact form. Stored in the database; 5 messages per hour per IP. */
export async function POST(req: NextRequest) {
  try {
    const body = Body.parse(await req.json());
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const ipHash = sha256(`contact:${ip}`);
    const [recent] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(contactMessages)
      .where(and(eq(contactMessages.ipHash, ipHash), gte(contactMessages.createdAt, new Date(Date.now() - 3600_000))));
    if ((recent?.n ?? 0) >= 5) return NextResponse.json({ error: "Too many messages — please try again later." }, { status: 429 });
    await db().insert(contactMessages).values({ name: body.name, email: body.email, topic: body.topic, message: body.message, ipHash });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
