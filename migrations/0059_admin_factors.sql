CREATE TABLE admin_factors (
  owner TEXT PRIMARY KEY,
  sealed TEXT NOT NULL,
  lastStep INTEGER NOT NULL,
  recovery TEXT NOT NULL
);
CREATE TABLE admin_devices (
  sessionHash TEXT PRIMARY KEY REFERENCES sessions(hash) ON DELETE CASCADE,
  owner TEXT NOT NULL,
  created INTEGER NOT NULL,
  method TEXT NOT NULL,
  device TEXT NOT NULL
);
CREATE INDEX admin_devices_owner ON admin_devices(owner);
CREATE TABLE admin_keys (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES admin_factors(owner) ON DELETE CASCADE,
  publicKey TEXT NOT NULL,
  counter INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE admin_challenges (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  value TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE admin_login_history (
  owner TEXT NOT NULL,
  created INTEGER NOT NULL,
  method TEXT NOT NULL,
  device TEXT NOT NULL
);
CREATE INDEX admin_history_time ON admin_login_history(owner,created);
CREATE INDEX admin_challenge_expiry ON admin_challenges(expires);
