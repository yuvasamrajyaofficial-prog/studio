-- Ledger of server-granted karma rewards.
-- The UNIQUE key makes one-time rewards (e.g. SOUL_ID_GENERATED) impossible to claim twice,
-- even under concurrent requests. `ref` is '' for one-time rewards, or the id of the thing
-- being rewarded (e.g. a chapter id) for per-item rewards.
CREATE TABLE IF NOT EXISTS karma_awards (
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, action, ref)
);
