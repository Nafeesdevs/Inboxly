import type { ProviderId } from "@inboxly/shared";

export interface OutgoingAttachment {
  filename: string;
  mimeType: string;
  content: Buffer;
}

export interface OutgoingEmail {
  from: { name: string | null; email: string };
  to: { name: string; email: string }[];
  cc: { name: string; email: string }[];
  subject: string;
  bodyText: string;
  attachments: OutgoingAttachment[];
  threadId?: string;
  inReplyToMessageId?: string;
  /** provider id of the message being replied to (Outlook uses createReply for proper threading) */
  replyToProviderMessageId?: string;
}

export interface InboxMessage {
  id: string;
  threadId: string | null;
  from: { name: string; email: string };
  subject: string;
  receivedAt: string;
  text: string;
  /** RFC 5322 Message-ID header, for In-Reply-To on replies */
  messageIdHeader: string | null;
}

export interface SendResult {
  providerMessageId: string;
  threadId: string | null;
}

export interface ProviderContact {
  name: string;
  email: string;
}

export interface TokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scopes: string[];
}

/**
 * Every mailbox provider implements this. Adding Zoho or IMAP later means one new class;
 * nothing in core changes. The same parity test suite runs against every implementation.
 */
export interface MailProvider {
  readonly id: ProviderId;
  send(email: OutgoingEmail): Promise<SendResult>;
  /** Pull the user's contacts (for deterministic recipient resolution). */
  listContacts(limit?: number): Promise<ProviderContact[]>;
  /** Only available when the user granted inbox-read scope. Used by follow-up reminders. */
  countRepliesInThread?(threadId: string, afterMessageId: string): Promise<number>;
  /** Recent inbox messages. Only present when the mailbox granted read access. */
  listInbox?(opts: { limit: number; sinceHours: number }): Promise<InboxMessage[]>;
  getMessage?(id: string): Promise<InboxMessage>;
}

/** Minimal HTML → text for email bodies (no external parser; good enough for summaries). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>(?!\n)/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

export function parseAddress(raw: string): { name: string; email: string } {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1]!.trim() || m[2]!.split("@")[0]!, email: m[2]!.trim().toLowerCase() };
  const email = raw.trim().toLowerCase();
  return { name: email.split("@")[0] ?? email, email };
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly kind: "auth" | "retryable" | "permanent",
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export async function providerFetch(url: string, init: RequestInit & { accessToken: string }): Promise<Response> {
  const { accessToken, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: { Authorization: `Bearer ${accessToken}`, ...(headers ?? {}) },
      signal: rest.signal ?? AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new ProviderError(`Network error: ${(err as Error).message}`, "retryable");
  }
  if (res.ok) return res;
  const detail = (await res.text().catch(() => "")).slice(0, 500);
  if (res.status === 401) throw new ProviderError(`Unauthorized: ${detail}`, "auth", 401);
  if (res.status === 403 && /insufficient|scope|consent/i.test(detail)) throw new ProviderError(`Missing permission: ${detail}`, "auth", 403);
  if (res.status === 429 || res.status >= 500) throw new ProviderError(`Provider busy (${res.status}): ${detail}`, "retryable", res.status);
  throw new ProviderError(`Provider rejected request (${res.status}): ${detail}`, "permanent", res.status);
}
