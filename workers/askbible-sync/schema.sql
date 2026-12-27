CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  locale TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS otp_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  device_id TEXT NOT NULL DEFAULT '',
  device_name TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'web',
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS reading_sync_docs (
  user_id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  revision TEXT NOT NULL,
  blobs_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

-- 查到同步文档（D-46）：独立于 reading_sync_docs，注销时一并删
CREATE TABLE IF NOT EXISTS chadao_sync_docs (
  user_id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  revision TEXT NOT NULL,
  blobs_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS feedback_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  email TEXT,
  locale TEXT,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_items_kind_created
  ON feedback_items(kind, created_at DESC);

CREATE TABLE IF NOT EXISTS mcp_proposals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_agent TEXT NOT NULL DEFAULT 'External AI',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_mcp_proposals_user_status
  ON mcp_proposals(user_id, status, created_at DESC);

-- 五款圣经应用跨端一次性免登票据（60 秒有效、单次即焚，注销时一并删）
CREATE TABLE IF NOT EXISTS sso_tickets (
  ticket_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sso_tickets_user_id ON sso_tickets(user_id);

-- 电视端上报（设备 UA、屏幕尺寸、播放错误码、网络状态；只留最近若干条）
CREATE TABLE IF NOT EXISTS tv_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ua TEXT,
  path TEXT,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tv_reports_created ON tv_reports(created_at DESC);

-- 祷告收藏与名字的跨设备同步（O-687，2026-12-23）：只增表。回滚 = DROP TABLE prayer_sync_docs，不影响其它表
CREATE TABLE IF NOT EXISTS prayer_sync_docs (
  user_id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  revision TEXT NOT NULL,
  blobs_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
