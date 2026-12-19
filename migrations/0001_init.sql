PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 password_hash TEXT NOT NULL, salt TEXT NOT NULL, ref_code TEXT NOT NULL UNIQUE,
 referred_by TEXT, balance INTEGER NOT NULL DEFAULT 0, total_income INTEGER NOT NULL DEFAULT 0,
 role TEXT NOT NULL DEFAULT 'user', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS investments (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), pkg_id TEXT NOT NULL,
 pkg_name TEXT NOT NULL, price INTEGER NOT NULL, daily_income INTEGER NOT NULL,
 total_income INTEGER NOT NULL, days INTEGER NOT NULL, days_paid INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'active', started_at TEXT NOT NULL, last_credited_date TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS deposits (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL,
 reference TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS withdrawals (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL,
 phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS income_logs (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL,
 amount INTEGER NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS announcements (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vip_claims (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), milestone TEXT NOT NULL,
 reward INTEGER NOT NULL, created_at TEXT NOT NULL, UNIQUE(user_id,milestone)
);
CREATE INDEX IF NOT EXISTS idx_investments_user ON investments(user_id);
CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(user_id);
CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id);
CREATE INDEX IF NOT EXISTS idx_logs_user ON income_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
