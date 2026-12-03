-- Templates & scheduled drafts
CREATE TABLE templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  command text NOT NULL,
  schedule_kind text NOT NULL DEFAULT 'none',      -- none | daily | weekdays | weekly
  schedule_time text,                               -- HH:MM in the user's timezone
  schedule_weekday integer,                         -- 0=Sun … 6=Sat (weekly only)
  enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  next_run_at timestamptz,
  run_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX templates_user_idx ON templates (user_id);
CREATE INDEX templates_due_idx ON templates (next_run_at) WHERE enabled;

-- Tone/length control and replies
ALTER TABLE drafts ADD COLUMN length text NOT NULL DEFAULT 'normal';
ALTER TABLE drafts ADD COLUMN reply_to_email text;
ALTER TABLE drafts ADD COLUMN in_reply_to_header text;
ALTER TABLE drafts ADD COLUMN reply_to_provider_id text;
ALTER TABLE drafts ADD COLUMN thread_context text;
ALTER TABLE drafts ADD COLUMN template_id uuid REFERENCES templates(id) ON DELETE SET NULL;

-- Contact form on the public site
CREATE TABLE contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  topic text NOT NULL,
  message text NOT NULL,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
