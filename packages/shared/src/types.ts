/** Shared domain types used by every package and app. */

/** "demo" is a sandbox mailbox: nothing leaves the server. Used for the public demo. */
export type ProviderId = "google" | "microsoft" | "demo";

export type DraftState =
  | "DRAFTING"
  | "NEEDS_CLARIFICATION"
  | "READY_FOR_REVIEW"
  | "APPROVED"
  | "QUEUED"
  | "SENT"
  | "CANCELLED"
  | "FAILED"
  | "RETRYING"
  | "DEAD";

export type ClaimType = "date" | "time" | "amount" | "deadline" | "promise" | "name" | "number" | "link" | "other";

export type ClaimSourceType = "command" | "upload" | "thread" | "contact" | "style" | "none";

export interface Recipient {
  name: string;
  email: string;
  contactId?: string;
  /** how the recipient was resolved — LLMs are never allowed to invent addresses */
  resolvedBy: "contact_exact" | "contact_fuzzy" | "typed_by_user" | "reply_to_sender";
  /** what the user called them ("@justin") — used to greet them the same way */
  mention?: string;
}

export interface Attachment {
  uploadId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ComposedEmail {
  from: string;
  to: Recipient[];
  cc: Recipient[];
  subject: string;
  bodyText: string;
  attachments: Attachment[];
  inReplyToMessageId?: string;
  threadId?: string;
}

export type FirewallSeverity = "block" | "confirm" | "info";

export interface FirewallFinding {
  rule: string;
  severity: FirewallSeverity;
  message: string;
}

export interface BlastRadius {
  recipientCount: number;
  externalDomains: string[];
  attachmentCount: number;
  sensitiveItems: string[];
  firstTimeRecipients: string[];
}
