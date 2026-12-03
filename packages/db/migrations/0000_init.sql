-- Inboxly AI — initial schema
-- Mirrors packages/db/src/schema.ts. Extensions: pgcrypto (UUIDs), pg_trgm (fuzzy names), vector (style embeddings).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text,
  avatar_url text,
  auth_provider text NOT NULL,
  auth_subject text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  default_output_language text NOT NULL DEFAULT 'en',
  signature text,
  session_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_auth_uq ON users (auth_provider, auth_subject);
CREATE UNIQUE INDEX users_email_uq ON users (email);

CREATE TABLE mailbox_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  address text NOT NULL,
  access_token_enc text NOT NULL,
  refresh_token_enc text,
  token_expires_at timestamptz,
  scopes text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'connected',
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX mailbox_user_provider_address_uq ON mailbox_accounts (user_id, provider, address);

CREATE TABLE contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}'::text[],
  transliterations text[] NOT NULL DEFAULT '{}'::text[],
  search_blob text NOT NULL DEFAULT '',
  relationship text,
  tone_profile jsonb,
  send_count integer NOT NULL DEFAULT 0,
  last_sent_at timestamptz,
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contacts_user_email_uq ON contacts (user_id, email);
CREATE INDEX contacts_search_trgm ON contacts USING gin (search_blob gin_trgm_ops);

CREATE TABLE commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  raw_text text NOT NULL,
  upload_ids text[] NOT NULL DEFAULT '{}'::text[],
  detected_language text,
  language_confidence real,
  plan jsonb,
  clarification jsonb,
  status text NOT NULL DEFAULT 'received',
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX commands_user_idx ON commands (user_id, created_at);

CREATE TABLE uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_key text NOT NULL,
  filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  reader_output jsonb,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX uploads_expires_idx ON uploads (expires_at);

CREATE TABLE drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  command_id uuid REFERENCES commands(id) ON DELETE SET NULL,
  mailbox_id uuid REFERENCES mailbox_accounts(id) ON DELETE SET NULL,
  version integer NOT NULL DEFAULT 1,
  state text NOT NULL DEFAULT 'DRAFTING',
  "to" jsonb NOT NULL DEFAULT '[]'::jsonb,
  cc jsonb NOT NULL DEFAULT '[]'::jsonb,
  subject text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  ai_body_text text,
  output_language text NOT NULL DEFAULT 'en',
  tone text NOT NULL DEFAULT 'auto',
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  firewall jsonb,
  send_at timestamptz,
  approved_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  thread_id text,
  follow_up_days integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX drafts_user_state_idx ON drafts (user_id, state);

CREATE TABLE claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  text text NOT NULL,
  claim_type text NOT NULL,
  normalized_value text,
  source_type text NOT NULL,
  source_ref text,
  source_excerpt text,
  verified boolean NOT NULL DEFAULT false,
  user_decision text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX claims_draft_idx ON claims (draft_id);

CREATE TABLE firewall_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  rule text NOT NULL,
  severity text NOT NULL,
  message text NOT NULL,
  acknowledged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  send_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  last_error text,
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX outbox_idem_uq ON outbox (idempotency_key);
CREATE INDEX outbox_status_idx ON outbox (status, send_at);

CREATE TABLE followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  check_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE style_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rule_text text NOT NULL,
  kind text NOT NULL,
  evidence_count integer NOT NULL DEFAULT 1,
  confidence real NOT NULL DEFAULT 0.3,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX style_rules_user_rule_uq ON style_rules (user_id, rule_text);

CREATE TABLE edit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  draft_id uuid REFERENCES drafts(id) ON DELETE SET NULL,
  edit_distance_pct real NOT NULL,
  ai_words integer NOT NULL DEFAULT 0,
  final_words integer NOT NULL DEFAULT 0,
  ai_signoff text,
  final_signoff text,
  removed_phrases text[] NOT NULL DEFAULT '{}'::text[],
  added_phrases text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX edit_events_user_idx ON edit_events (user_id, created_at);

CREATE TABLE style_examples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  text text NOT NULL,
  embedding vector(256) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX style_examples_embedding_idx ON style_examples USING hnsw (embedding vector_cosine_ops);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  user_id uuid,
  actor text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_user_idx ON audit_log (user_id, created_at);

CREATE TABLE deletion_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash text NOT NULL,
  summary jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
