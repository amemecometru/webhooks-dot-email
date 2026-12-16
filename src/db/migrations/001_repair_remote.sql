-- One-time repair: brings the existing remote DB up to the shape in schema.sql.
-- Run ONCE against the remote DB. NOT idempotent — SQLite has no ADD COLUMN IF NOT EXISTS.

-- inbound_emails -----------------------------------------------------------
ALTER TABLE inbound_emails ADD COLUMN inbox_id TEXT;
ALTER TABLE inbound_emails ADD COLUMN status TEXT NOT NULL DEFAULT 'accepted';
ALTER TABLE inbound_emails ADD COLUMN message_id TEXT;
ALTER TABLE inbound_emails ADD COLUMN in_reply_to TEXT;
ALTER TABLE inbound_emails ADD COLUMN thread_id TEXT;
ALTER TABLE inbound_emails ADD COLUMN reply_text TEXT;
ALTER TABLE inbound_emails ADD COLUMN reply_text_confidence TEXT;
ALTER TABLE inbound_emails ADD COLUMN "references" TEXT;

-- emails -------------------------------------------------------------------
ALTER TABLE emails ADD COLUMN tags TEXT;
ALTER TABLE emails ADD COLUMN in_reply_to TEXT;
ALTER TABLE emails ADD COLUMN "references" TEXT;

-- inboxes (absent entirely) ------------------------------------------------
CREATE TABLE IF NOT EXISTS inboxes (
  inbox_id        TEXT PRIMARY KEY,
  agent_id        TEXT NOT NULL,
  address         TEXT UNIQUE NOT NULL,
  name            TEXT,
  callback_url    TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TEXT NOT NULL,
  allowed_senders TEXT,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);

-- indexes that depend on the new columns -----------------------------------
CREATE INDEX IF NOT EXISTS idx_inboxes_agent ON inboxes(agent_id);
CREATE INDEX IF NOT EXISTS idx_inbound_inbox ON inbound_emails(inbox_id);
CREATE INDEX IF NOT EXISTS idx_inbound_inbox_received ON inbound_emails(inbox_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_thread ON inbound_emails(inbox_id, thread_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_sender_inbox ON inbound_emails(inbox_id, from_email);
