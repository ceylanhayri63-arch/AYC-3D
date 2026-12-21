CREATE TABLE IF NOT EXISTS chat_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  window_minute INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_chat_rate_window ON chat_rate_limits(window_minute);
