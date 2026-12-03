import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoProvider } from "./demo";
import { GmailProvider } from "./gmail";
import { OutlookProvider } from "./outlook";
import { ProviderError, type MailProvider, type OutgoingEmail } from "./types";

/**
 * PROVIDER PARITY: the same behaviours are asserted against every MailProvider.
 * A feature only ships when it passes for Gmail, Outlook and the demo sandbox.
 */

const email: OutgoingEmail = {
  from: { name: "Jhon", email: "Jhon@acme.com" },
  to: [{ name: "Justin", email: "justin@acme.com" }],
  cc: [{ name: "HR Team", email: "hr@acme.com" }],
  subject: "Leave request – 16 Nov",
  bodyText: "Hi Justin,\n\nவணக்கம். Leave tomorrow.\n\nJhon",
  attachments: [{ filename: "note.txt", mimeType: "text/plain", content: Buffer.from("hello") }],
};

type Call = { url: string; init: RequestInit };

function mockFetch(responder: (call: Call) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    return responder(call);
  });
  return calls;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PROVIDERS: { name: string; make: () => MailProvider; okResponder: (c: Call) => Response; sendCallCount: number }[] = [
  {
    name: "Gmail",
    make: () => new GmailProvider("token-g"),
    okResponder: () => json({ id: "gm-1", threadId: "th-1" }),
    sendCallCount: 1,
  },
  {
    name: "Outlook",
    make: () => new OutlookProvider("token-o"),
    okResponder: (c) => (c.url.endsWith("/send") ? new Response(null, { status: 202 }) : json({ id: "ol-1", conversationId: "conv-1" })),
    sendCallCount: 2,
  },
];

afterEach(() => vi.unstubAllGlobals());

describe.each(PROVIDERS)("$name provider parity", ({ make, okResponder, sendCallCount }) => {
  it("sends to/cc/subject/body/attachments and returns message + thread ids", async () => {
    const calls = mockFetch(okResponder);
    const res = await make().send(email);
    expect(res.providerMessageId).toBeTruthy();
    expect(res.threadId).toBeTruthy();
    expect(calls).toHaveLength(sendCallCount);
    const auth = (calls[0]!.init.headers as Record<string, string>).Authorization;
    expect(auth).toMatch(/^Bearer token-/);
    const payload = String(calls[0]!.init.body);
    const decoded = payload.includes('"raw"') ? Buffer.from(JSON.parse(payload).raw, "base64url").toString("utf8") : payload;
    for (const needle of ["justin@acme.com", "hr@acme.com", "note.txt"]) expect(decoded).toContain(needle);
  });

  it("maps 401 to an auth error (→ reconnect, never silent retry)", async () => {
    mockFetch(() => new Response("expired", { status: 401 }));
    await expect(make().send(email)).rejects.toMatchObject({ kind: "auth" });
  });

  it("maps 429/5xx to retryable errors (→ BullMQ backoff)", async () => {
    mockFetch(() => new Response("slow down", { status: 429 }));
    await expect(make().send(email)).rejects.toMatchObject({ kind: "retryable" });
  });

  it("maps other 4xx to permanent errors (→ user notified, no retry)", async () => {
    mockFetch(() => new Response("bad recipient", { status: 400 }));
    const err = await make().send(email).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.kind).toBe("permanent");
  });

  it("treats network failures as retryable", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    await expect(make().send(email)).rejects.toMatchObject({ kind: "retryable" });
  });
});

describe("Demo sandbox parity", () => {
  it("builds the real MIME message but never calls the network", async () => {
    const calls = mockFetch(() => json({}));
    const res = await new DemoProvider().send(email);
    expect(res.providerMessageId).toMatch(/^demo_/);
    expect(calls).toHaveLength(0);
  });
  it("still rejects header injection like the real providers", async () => {
    await expect(new DemoProvider().send({ ...email, subject: "x\r\nBcc: evil@x.com" })).rejects.toThrow(/header injection/);
  });
});
