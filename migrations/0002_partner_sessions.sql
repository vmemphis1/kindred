-- Blind shortlist sessions shared by two people. Neither of them needs an account.
-- Both lists of picks stay in this table: each person is only ever told the names that both picked.

CREATE TABLE IF NOT EXISTS partner_sessions (
  id TEXT PRIMARY KEY,
  invite_hash TEXT NOT NULL,
  host_token_hash TEXT NOT NULL,
  guest_token_hash TEXT,
  host_picks TEXT NOT NULL DEFAULT '[]',
  guest_picks TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_partner_sessions_expires_at ON partner_sessions(expires_at);
