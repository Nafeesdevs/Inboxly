-- Chat channels (Telegram today; WhatsApp later). A chat is linked to a user with a one-time code.
CREATE TABLE channel_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel text NOT NULL,
  external_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX channel_links_uq ON channel_links (channel, external_id);
CREATE INDEX channel_links_user_idx ON channel_links (user_id);

CREATE TABLE link_codes (
  code text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel text NOT NULL,
  expires_at timestamptz NOT NULL
);
