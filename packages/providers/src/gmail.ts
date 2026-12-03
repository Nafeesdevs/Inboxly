import { buildMime, toBase64Url } from "./mime";
import { htmlToText, parseAddress, providerFetch, type InboxMessage, type MailProvider, type OutgoingEmail, type ProviderContact, type SendResult } from "./types";

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
  headers?: { name: string; value: string }[];
}

function findBody(part: GmailPart, mime: string): string | null {
  if (part.mimeType === mime && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const p of part.parts ?? []) {
    const found = findBody(p, mime);
    if (found) return found;
  }
  return null;
}

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
const PEOPLE = "https://people.googleapis.com/v1";

export class GmailProvider implements MailProvider {
  readonly id = "google" as const;

  constructor(
    private readonly accessToken: string,
    private readonly scopes: string[] = [],
  ) {
    if (this.scopes.some((s) => s.endsWith("gmail.readonly"))) {
      this.countRepliesInThread = this.countRepliesImpl.bind(this);
      this.listInbox = this.listInboxImpl.bind(this);
      this.getMessage = this.getMessageImpl.bind(this);
    }
  }

  countRepliesInThread?: (threadId: string, afterMessageId: string) => Promise<number>;
  listInbox?: (opts: { limit: number; sinceHours: number }) => Promise<InboxMessage[]>;
  getMessage?: (id: string) => Promise<InboxMessage>;

  private async listInboxImpl(opts: { limit: number; sinceHours: number }): Promise<InboxMessage[]> {
    const days = Math.max(1, Math.ceil(opts.sinceHours / 24));
    const url = `${GMAIL}/messages?labelIds=INBOX&maxResults=${Math.min(opts.limit, 50)}&q=${encodeURIComponent(`newer_than:${days}d -category:promotions`)}`;
    const res = await providerFetch(url, { accessToken: this.accessToken });
    const json = (await res.json()) as { messages?: { id: string }[] };
    const ids = (json.messages ?? []).map((m) => m.id);
    return Promise.all(ids.map((id) => this.getMessageImpl(id)));
  }

  private async getMessageImpl(id: string): Promise<InboxMessage> {
    const res = await providerFetch(`${GMAIL}/messages/${encodeURIComponent(id)}?format=full`, { accessToken: this.accessToken });
    const m = (await res.json()) as { id: string; threadId?: string; internalDate?: string; payload?: GmailPart; snippet?: string };
    const header = (name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
    const plain = m.payload ? findBody(m.payload, "text/plain") : null;
    const html = !plain && m.payload ? findBody(m.payload, "text/html") : null;
    return {
      id: m.id,
      threadId: m.threadId ?? null,
      from: parseAddress(header("From")),
      subject: header("Subject") || "(no subject)",
      receivedAt: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
      text: (plain ?? (html ? htmlToText(html) : (m.snippet ?? ""))).slice(0, 8000),
      messageIdHeader: header("Message-ID") || null,
    };
  }

  async send(email: OutgoingEmail): Promise<SendResult> {
    const raw = toBase64Url(buildMime(email));
    const res = await providerFetch(`${GMAIL}/messages/send`, {
      method: "POST",
      accessToken: this.accessToken,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw, ...(email.threadId ? { threadId: email.threadId } : {}) }),
    });
    const json = (await res.json()) as { id: string; threadId?: string };
    return { providerMessageId: json.id, threadId: json.threadId ?? null };
  }

  async listContacts(limit = 2000): Promise<ProviderContact[]> {
    const out = new Map<string, ProviderContact>();

    const collect = (people: { names?: { displayName?: string }[]; emailAddresses?: { value?: string }[] }[] = []) => {
      for (const p of people) {
        const name = p.names?.[0]?.displayName;
        for (const e of p.emailAddresses ?? []) {
          if (e.value && !out.has(e.value.toLowerCase())) {
            out.set(e.value.toLowerCase(), { name: name ?? e.value.split("@")[0]!, email: e.value.toLowerCase() });
          }
        }
      }
    };

    // Saved contacts
    let pageToken: string | undefined;
    do {
      const url = new URL(`${PEOPLE}/people/me/connections`);
      url.searchParams.set("personFields", "names,emailAddresses");
      url.searchParams.set("pageSize", "1000");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const res = await providerFetch(url.toString(), { accessToken: this.accessToken });
      const json = (await res.json()) as { connections?: never[]; nextPageToken?: string };
      collect(json.connections);
      pageToken = json.nextPageToken;
    } while (pageToken && out.size < limit);

    // "Other contacts" = people you emailed but never saved. Most real recipients live here.
    pageToken = undefined;
    do {
      const url = new URL(`${PEOPLE}/otherContacts`);
      url.searchParams.set("readMask", "names,emailAddresses");
      url.searchParams.set("pageSize", "1000");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      try {
        const res = await providerFetch(url.toString(), { accessToken: this.accessToken });
        const json = (await res.json()) as { otherContacts?: never[]; nextPageToken?: string };
        collect(json.otherContacts);
        pageToken = json.nextPageToken;
      } catch {
        break; // scope not granted — saved contacts are enough
      }
    } while (pageToken && out.size < limit);

    return [...out.values()].slice(0, limit);
  }

  private async countRepliesImpl(threadId: string, afterMessageId: string): Promise<number> {
    const res = await providerFetch(`${GMAIL}/threads/${encodeURIComponent(threadId)}?format=minimal`, { accessToken: this.accessToken });
    const json = (await res.json()) as { messages?: { id: string; labelIds?: string[] }[] };
    const msgs = json.messages ?? [];
    const idx = msgs.findIndex((m) => m.id === afterMessageId);
    return msgs.slice(idx + 1).filter((m) => !(m.labelIds ?? []).includes("SENT")).length;
  }
}
