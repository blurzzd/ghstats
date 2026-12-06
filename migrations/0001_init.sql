-- GHStats D1 Database Schema
-- Stores cached GitHub statistics snapshots and personal Markdown generator presets.

CREATE TABLE IF NOT EXISTS stats_cache (
  cache_key TEXT PRIMARY KEY,
  github_login TEXT NOT NULL,
  year INTEGER NOT NULL,
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stats_cache_expires ON stats_cache (expires_at);

CREATE TABLE IF NOT EXISTS user_preferences (
  pref_key TEXT PRIMARY KEY,
  config_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS readme_publish_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  github_login TEXT NOT NULL,
  target_repo TEXT NOT NULL,
  branch_name TEXT NOT NULL,
  pr_url TEXT NOT NULL,
  pr_number INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
