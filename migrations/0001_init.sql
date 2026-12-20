CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  referral_code TEXT UNIQUE NOT NULL,
  referred_by TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  balance INTEGER NOT NULL DEFAULT 0,
  total_income INTEGER NOT NULL DEFAULT 0,
  total_deposit INTEGER NOT NULL DEFAULT 0,
  total_withdraw INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  daily_income INTEGER NOT NULL,
  days INTEGER NOT NULL,
  is_locked_maturity INTEGER NOT NULL DEFAULT 0,
  total_maturity_income INTEGER,
  limit_per_user INTEGER,
  image_url TEXT
);

CREATE TABLE IF NOT EXISTS investments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  package_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  price INTEGER NOT NULL,
  daily_income INTEGER NOT NULL,
  days INTEGER NOT NULL,
  days_credited INTEGER NOT NULL DEFAULT 0,
  is_locked_maturity INTEGER NOT NULL DEFAULT 0,
  total_maturity_income INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  last_credited_date TEXT,
  purchased_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deposits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  tx_ref TEXT,
  sender_phone TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS withdrawals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  payout_phone TEXT NOT NULL,
  payout_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS income_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vip_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  milestone INTEGER NOT NULL,
  reward_amount INTEGER NOT NULL,
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, milestone)
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR REPLACE INTO packages (id,name,price,daily_income,days,is_locked_maturity,total_maturity_income,limit_per_user,image_url) VALUES
('f1-starter','F1 Starter GT',30000,8500,30,0,NULL,1,'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=600&q=80'),
('f1-turbo-3d','F1 Turbo Sprint (3D Locked)',50000,0,3,1,132000,1,'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=600&q=80'),
('f1-coupe-30d','F1 Apex Coupe',50000,12000,30,0,NULL,NULL,'https://images.unsplash.com/photo-1553440569-bcc63803a83d?w=600&q=80'),
('f1-v8','F1 V8 Roadster',64000,21000,20,0,NULL,NULL,'https://images.unsplash.com/photo-1525609004556-c46c7d6cf023?w=600&q=80'),
('f1-hyper','F1 Hypercar Pro',1000000,150000,30,0,NULL,NULL,'https://images.unsplash.com/photo-1542362567-b07e54358753?w=600&q=80'),
('f1-team','F1 Grand Prix Fleet',5000000,890000,30,0,NULL,NULL,'https://images.unsplash.com/photo-1614200187524-dc4b892acf16?w=600&q=80');
