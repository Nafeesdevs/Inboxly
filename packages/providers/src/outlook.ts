import { htmlToText, providerFetch, type InboxMessage, type MailProvider, type OutgoingEmail, type ProviderContact, type SendResult } from "./types";

interface GraphMessage {
  id: string;
  conversationId?: string;
  subject?: string;
  receivedDateTime?: string;
  internetMessageId?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  body?: { contentType?: string; content?: string };
  bodyPreview?: string;
}

const toInbox = (m: GraphMessage): InboxMessage => ({
  id: m.id,
  threadId: m.conversationId ?? null,
  from: { name: m.from?.emailAddress?.name ?? m.from?.emailAddress?.address ?? "Unknown", email: (m.from?.emailAddress?.address ?? "").toLowerCase() },
  subject: m.subject || "(no subject)",
  receivedAt: m.receivedDateTime ?? new Date().toISOString(),
  text: (m.body?.contentType === "html" ? htmlToText(m.body.content ?? "") : (m.body?.content ?? m.bodyPreview ?? "")).slice(0, 8000),
  messageIdHeader: m.internetMessageId ?? null,
});

const SELECT = "id,conversationId,subject,receivedDateTime,internetMessageId,from,body,bodyPreview";

const GRAPH = "https://graph.microsoft.com/v1.0";

/**
 * Microsoft Graph adapter. Works for personal Outlook.com and work/school M365 accounts
 * (the app is registered as multitenant + personal, using the /common endpoint).
 *
 * Sending is done as create-draft → send, instead of /me/sendMail, because sendMail
 * returns 202 with no message id. We need the id and conversationId for the audit log,
 * follow-ups and replies.
 */
export class OutlookProvider implements MailProvider {
  readonly id = "microsoft" as const;

  constructor(
    private readonly accessToken: string,
    private readonly scopes: string[] = [],
  ) {
    if (this.scopes.some((s) => /Mail\.Read/i.test(s))) {
      this.countRepliesInThread = this.countRepliesImpl.bind(this);
      this.listInbox = this.listInboxImpl.bind(this);
      this.getMessage = this.getMessageImpl.bind(this);
    }
  }

  countRepliesInThread?: (threadId: string, afterMessageId: string) => Promise<number>;
  listInbox?: (opts: { limit: number; sinceHours: number }) => Promise<InboxMessage[]>;
  getMessage?: (id: string) => Promise<InboxMessage>;

  private async listInboxImpl(opts: { limit: number; sinceHours: number }): Promise<InboxMessage[]> {
    const since = new Date(Date.now() - opts.sinceHours * 3600_000).toISOString();
    const url = `${GRAPH}/me/mailFolders/inbox/messages?$top=${Math.min(opts.limit, 50)}&$orderby=receivedDateTime desc&$filter=${encodeURIComponent(`receivedDateTime ge ${since}`)}&$select=${SELECT}`;
    const res = await providerFetch(url, { accessToken: this.accessToken, headers: { Prefer: 'outlook.body-content-type="text"' } });
    const json = (await res.json()) as { value?: GraphMessage[] };
    return (json.value ?? []).map(toInbox);
  }

  private async getMessageImpl(id: string): Promise<InboxMessage> {
    const res = await providerFetch(`${GRAPH}/me/messages/${encodeURIComponent(id)}?$select=${SELECT}`, {
      accessToken: this.accessToken,
      headers: { Prefer: 'outlook.body-content-type="text"' },
    });
    return toInbox((await res.json()) as GraphMessage);
  }

  async send(email: OutgoingEmail): Promise<SendResult> {
    const MAX_INLINE_ATTACHMENT = 3 * 1024 * 1024; // Graph inline attachment limit
    for (const a of email.attachments) {
      if (a.content.length > MAX_INLINE_ATTACHMENT) {
        throw new Error(`Attachment ${a.filename} is larger than 3 MB; Outlook needs an upload session for large files.`);
      }
    }

    if (email.replyToProviderMessageId) return this.sendReply(email);

    const draftRes = await providerFetch(`${GRAPH}/me/messages`, {
      method: "POST",
      accessToken: this.accessToken,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: email.subject,
        body: { contentType: "Text", content: email.bodyText },
        toRecipients: email.to.map((r) => ({ emailAddress: { address: r.email, name: r.name } })),
        ccRecipients: email.cc.map((r) => ({ emailAddress: { address: r.email, name: r.name } })),
        attachments: email.attachments.map((a) => ({
          "@odata.type": "#microsoft.graph.fileAttachment",
          name: a.filename,
          contentType: a.mimeType,
          contentBytes: a.content.toString("base64"),
        })),
        internetMessageHeaders: [{ name: "X-Mailer", value: "Inboxly AI" }],
      }),
    });
    const draft = (await draftRes.json()) as { id: string; conversationId?: string };

    await providerFetch(`${GRAPH}/me/messages/${encodeURIComponent(draft.id)}/send`, {
      method: "POST",
      accessToken: this.accessToken,
      headers: { "Content-Length": "0" },
    });

    return { providerMessageId: draft.id, threadId: draft.conversationId ?? null };
  }

  /** Replies via createReply so Outlook threads the conversation correctly. */
  private async sendReply(email: OutgoingEmail): Promise<SendResult> {
    const created = await providerFetch(`${GRAPH}/me/messages/${encodeURIComponent(email.replyToProviderMessageId!)}/createReply`, {
      method: "POST",
      accessToken: this.accessToken,
      headers: { "Content-Length": "0" },
    });
    const draft = (await created.json()) as { id: string; conversationId?: string };
    await providerFetch(`${GRAPH}/me/messages/${encodeURIComponent(draft.id)}`, {
      method: "PATCH",
      accessToken: this.accessToken,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: email.subject,
        body: { contentType: "Text", content: email.bodyText },
        toRecipients: email.to.map((r) => ({ emailAddress: { address: r.email, name: r.name } })),
        ccRecipients: email.cc.map((r) => ({ emailAddress: { address: r.email, name: r.name } })),
      }),
    });
    for (const a of email.attachments) {
      await providerFetch(`${GRAPH}/me/messages/${encodeURIComponent(draft.id)}/attachments`, {
        method: "POST",
        accessToken: this.accessToken,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "@odata.type": "#microsoft.graph.fileAttachment", name: a.filename, contentType: a.mimeType, contentBytes: a.content.toString("base64") }),
      });
    }
    await providerFetch(`${GRAPH}/me/messages/${encodeURIComponent(draft.id)}/send`, { method: "POST", accessToken: this.accessToken, headers: { "Content-Length": "0" } });
    return { providerMessageId: draft.id, threadId: draft.conversationId ?? null };
  }

  async listContacts(limit = 2000): Promise<ProviderContact[]> {
    const out = new Map<string, ProviderContact>();

    // People API: ranked by how often you communicate — best source for "who is Justin?"
    try {
      const res = await providerFetch(`${GRAPH}/me/people?$top=${Math.min(limit, 1000)}&$select=displayName,scoredEmailAddresses`, {
        accessToken: this.accessToken,
      });
      const json = (await res.json()) as { value?: { displayName?: string; scoredEmailAddresses?: { address?: string }[] }[] };
      for (const p of json.value ?? []) {
        for (const e of p.scoredEmailAddresses ?? []) {
          if (e.address && !out.has(e.address.toLowerCase())) {
            out.set(e.address.toLowerCase(), { name: p.displayName ?? e.address.split("@")[0]!, email: e.address.toLowerCase() });
          }
        }
      }
    } catch {
      /* People.Read not granted; fall through to saved contacts */
    }

    let url: string | undefined = `${GRAPH}/me/contacts?$top=500&$select=displayName,emailAddresses`;
    while (url && out.size < limit) {
      const res = await providerFetch(url, { accessToken: this.accessToken });
      const json = (await res.json()) as {
        value?: { displayName?: string; emailAddresses?: { address?: string; name?: string }[] }[];
        "@odata.nextLink"?: string;
      };
      for (const c of json.value ?? []) {
        for (const e of c.emailAddresses ?? []) {
          if (e.address && !out.has(e.address.toLowerCase())) {
            out.set(e.address.toLowerCase(), { name: c.displayName ?? e.name ?? e.address, email: e.address.toLowerCase() });
          }
        }
      }
      url = json["@odata.nextLink"];
    }
    return [...out.values()].slice(0, limit);
  }

  private async countRepliesImpl(threadId: string, afterMessageId: string): Promise<number> {
    const filter = encodeURIComponent(`conversationId eq '${threadId.replace(/'/g, "''")}'`);
    const res = await providerFetch(`${GRAPH}/me/messages?$filter=${filter}&$select=id,from,sentDateTime&$top=50`, {
      accessToken: this.accessToken,
    });
    const json = (await res.json()) as { value?: { id: string; sentDateTime?: string }[] };
    const msgs = (json.value ?? []).sort((a, b) => (a.sentDateTime ?? "").localeCompare(b.sentDateTime ?? ""));
    const idx = msgs.findIndex((m) => m.id === afterMessageId);
    return Math.max(0, msgs.length - (idx + 1));
  }
}
