import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import type {
  Attachment,
  BlastRadius,
  ClaimSourceType,
  ClaimType,
  DraftState,
  FirewallFinding,
  ProviderId,
  Recipient,
} from "@inboxly/shared";

/**
 * Keep this file in sync with migrations/0000_init.sql.
 * The SQL file is the source of truth for extensions and indexes.
 */

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    authProvider: text("auth_provider").$type<ProviderId>().notNull(),
    authSubject: text("auth_subject").notNull(),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    defaultOutputLanguage: text("default_output_language").notNull().default("en"),
    signature: text("signature"),
    /** bumping this invalidates every session (used by the kill switch) */
    sessionVersion: integer("session_version").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_auth_uq").on(t.authProvider, t.authSubject), uniqueIndex("users_email_uq").on(t.email)],
);

export const mailboxAccounts = pgTable(
  "mailbox_accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").$type<ProviderId>().notNull(),
    address: text("address").notNull(),
    accessTokenEnc: text("access_token_enc").notNull(),
    refreshTokenEnc: text("refresh_token_enc"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    scopes: text("scopes").array().notNull().default(sql`'{}'::text[]`),
    status: text("status").$type<"connected" | "needs_reconnect" | "revoked">().notNull().default("connected"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("mailbox_user_provider_address_uq").on(t.userId, t.provider, t.address)],
);

export type ToneProfile = {
  formality: "casual" | "neutral" | "formal";
  greeting?: string;
  signoff?: string;
  notes?: string;
};

export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    transliterations: text("transliterations").array().notNull().default(sql`'{}'::text[]`),
    /** lowercased name + aliases + transliterations, trigram-indexed for fuzzy search */
    searchBlob: text("search_blob").notNull().default(""),
    relationship: text("relationship").$type<"manager" | "colleague" | "friend" | "client" | "family" | "other">(),
    toneProfile: jsonb("tone_profile").$type<ToneProfile>(),
    sendCount: integer("send_count").notNull().default(0),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    source: text("source").$type<"google" | "microsoft" | "demo" | "manual" | "sent">().notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("contacts_user_email_uq").on(t.userId, t.email)],
);

export type Plan = {
  action: "send_email" | "reply" | "schedule_email" | "summarize_file" | "unknown";
  recipientMentions: string[];
  ccMentions: string[];
  subjectHint: string;
  bodyPoints: string[];
  dateIso: string | null;
  sendAtIso: string | null;
  tone: "casual" | "neutral" | "formal" | "auto";
  outputLanguage: string;
  attachUploadIds: string[];
  fileInstruction: { mode: "none" | "first_n_lines" | "summary_n_lines" | "full" | "ambiguous"; n: number | null };
  followUpDays: number | null;
  ambiguities: { field: string; question: string; options: string[] }[];
};

export const commands = pgTable(
  "commands",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rawText: text("raw_text").notNull(),
    /** files the user attached to this command (attached to the email or used as content) */
    uploadIds: text("upload_ids").array().notNull().default(sql`'{}'::text[]`),
    detectedLanguage: text("detected_language"),
    languageConfidence: real("language_confidence"),
    plan: jsonb("plan").$type<Plan>(),
    clarification: jsonb("clarification").$type<{ questions: Plan["ambiguities"]; answers?: Record<string, string> }>(),
    status: text("status").$type<"received" | "planned" | "needs_clarification" | "drafted" | "failed">().notNull().default("received"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("commands_user_idx").on(t.userId, t.createdAt)],
);

export type ReaderOutput = {
  documentType: string;
  summary: string;
  keyFacts: { label: string; value: string; line: number | null }[];
  /** extracted text lines (max 500). Used by code for "first N lines"; never shown to the Planner. */
  lines: string[];
  suspiciousInstructions: string[];
  containsPii: boolean;
  extractionEmpty: boolean;
};

export const uploads = pgTable("uploads", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  readerOutput: jsonb("reader_output").$type<ReaderOutput>(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const drafts = pgTable(
  "drafts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    commandId: uuid("command_id").references(() => commands.id, { onDelete: "set null" }),
    mailboxId: uuid("mailbox_id").references(() => mailboxAccounts.id, { onDelete: "set null" }),
    version: integer("version").notNull().default(1),
    state: text("state").$type<DraftState>().notNull().default("DRAFTING"),
    to: jsonb("to").$type<Recipient[]>().notNull().default(sql`'[]'::jsonb`),
    cc: jsonb("cc").$type<Recipient[]>().notNull().default(sql`'[]'::jsonb`),
    subject: text("subject").notNull().default(""),
    bodyText: text("body_text").notNull().default(""),
    /** what the AI wrote, kept so the learn worker can diff it against what was sent */
    aiBodyText: text("ai_body_text"),
    outputLanguage: text("output_language").notNull().default("en"),
    tone: text("tone").notNull().default("auto"),
    attachments: jsonb("attachments").$type<Attachment[]>().notNull().default(sql`'[]'::jsonb`),
    firewall: jsonb("firewall").$type<{ findings: FirewallFinding[]; blastRadius: BlastRadius; passed: boolean }>(),
    sendAt: timestamp("send_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    providerMessageId: text("provider_message_id"),
    threadId: text("thread_id"),
    followUpDays: integer("follow_up_days"),
    /** "normal" | "short" — set by the tone/length control */
    length: text("length").$type<"normal" | "short">().notNull().default("normal"),
    /** set when this draft replies to an email in the user's inbox */
    replyToEmail: text("reply_to_email"),
    inReplyToHeader: text("in_reply_to_header"),
    replyToProviderId: text("reply_to_provider_id"),
    /** the email being replied to — evidence for Fact-Lock (deleted with the account) */
    threadContext: text("thread_context"),
    templateId: uuid("template_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("drafts_user_state_idx").on(t.userId, t.state)],
);

export const claims = pgTable(
  "claims",
  {
    id: id(),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => drafts.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    claimType: text("claim_type").$type<ClaimType>().notNull(),
    normalizedValue: text("normalized_value"),
    sourceType: text("source_type").$type<ClaimSourceType>().notNull(),
    sourceRef: text("source_ref"),
    sourceExcerpt: text("source_excerpt"),
    verified: boolean("verified").notNull().default(false),
    userDecision: text("user_decision").$type<"approved" | "removed">(),
    createdAt: createdAt(),
  },
  (t) => [index("claims_draft_idx").on(t.draftId)],
);

export const firewallDecisions = pgTable("firewall_decisions", {
  id: id(),
  draftId: uuid("draft_id")
    .notNull()
    .references(() => drafts.id, { onDelete: "cascade" }),
  rule: text("rule").notNull(),
  severity: text("severity").$type<"block" | "confirm" | "info">().notNull(),
  message: text("message").notNull(),
  acknowledged: boolean("acknowledged").notNull().default(false),
  createdAt: createdAt(),
});

export const outbox = pgTable(
  "outbox",
  {
    id: id(),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => drafts.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    sendAt: timestamp("send_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    status: text("status").$type<"pending" | "sending" | "sent" | "failed" | "cancelled" | "dead">().notNull().default("pending"),
    lastError: text("last_error"),
    providerMessageId: text("provider_message_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("outbox_idem_uq").on(t.idempotencyKey), index("outbox_status_idx").on(t.status, t.sendAt)],
);

export const followups = pgTable("followups", {
  id: id(),
  draftId: uuid("draft_id")
    .notNull()
    .references(() => drafts.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  checkAt: timestamp("check_at", { withTimezone: true }).notNull(),
  status: text("status").$type<"pending" | "replied" | "reminded" | "cancelled">().notNull().default("pending"),
  createdAt: createdAt(),
});

export const styleRules = pgTable(
  "style_rules",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ruleText: text("rule_text").notNull(),
    kind: text("kind").$type<"remove_phrase" | "prefer_phrase" | "signoff" | "greeting" | "length" | "other">().notNull(),
    evidenceCount: integer("evidence_count").notNull().default(1),
    confidence: real("confidence").notNull().default(0.3),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("style_rules_user_rule_uq").on(t.userId, t.ruleText)],
);

export const editEvents = pgTable(
  "edit_events",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    draftId: uuid("draft_id").references(() => drafts.id, { onDelete: "set null" }),
    editDistancePct: real("edit_distance_pct").notNull(),
    aiWords: integer("ai_words").notNull().default(0),
    finalWords: integer("final_words").notNull().default(0),
    aiSignoff: text("ai_signoff"),
    finalSignoff: text("final_signoff"),
    removedPhrases: text("removed_phrases").array().notNull().default(sql`'{}'::text[]`),
    addedPhrases: text("added_phrases").array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
  },
  (t) => [index("edit_events_user_idx").on(t.userId, t.createdAt)],
);

export const styleExamples = pgTable("style_examples", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  text: text("text").notNull(),
  embedding: vector("embedding", { dimensions: 256 }).notNull(),
  createdAt: createdAt(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"send_failed" | "reconnect_needed" | "follow_up" | "sent" | "info">().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: uuid("user_id"),
    actor: text("actor").$type<"user" | "system" | "worker">().notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("audit_user_idx").on(t.userId, t.createdAt)],
);

export const templates = pgTable(
  "templates",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** a normal Inboxly command, any language; may use {today}, {tomorrow}, {weekday} */
    command: text("command").notNull(),
    scheduleKind: text("schedule_kind").$type<"none" | "daily" | "weekdays" | "weekly">().notNull().default("none"),
    scheduleTime: text("schedule_time"),
    scheduleWeekday: integer("schedule_weekday"),
    enabled: boolean("enabled").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    runCount: integer("run_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("templates_user_idx").on(t.userId)],
);

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  topic: text("topic").notNull(),
  message: text("message").notNull(),
  ipHash: text("ip_hash"),
  createdAt: createdAt(),
});

/** A chat (e.g. a Telegram chat id) linked to a user. */
export const channelLinks = pgTable(
  "channel_links",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channel: text("channel").$type<"telegram">().notNull(),
    externalId: text("external_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("channel_links_uq").on(t.channel, t.externalId), index("channel_links_user_idx").on(t.userId)],
);

export const linkCodes = pgTable("link_codes", {
  code: text("code").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  channel: text("channel").$type<"telegram">().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Kept after account deletion so the user can prove what was erased. No FK on purpose. */
export const deletionReceipts = pgTable("deletion_receipts", {
  id: id(),
  emailHash: text("email_hash").notNull(),
  summary: jsonb("summary").$type<Record<string, number>>().notNull(),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type MailboxAccount = typeof mailboxAccounts.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Command = typeof commands.$inferSelect;
export type Upload = typeof uploads.$inferSelect;
export type Draft = typeof drafts.$inferSelect;
export type Claim = typeof claims.$inferSelect;
export type OutboxRow = typeof outbox.$inferSelect;
export type StyleRule = typeof styleRules.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Template = typeof templates.$inferSelect;
