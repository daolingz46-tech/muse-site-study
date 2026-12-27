CREATE TABLE agent_email (
  agentId TEXT PRIMARY KEY REFERENCES agent_credentials(agentId) ON DELETE CASCADE,
  email TEXT COLLATE NOCASE UNIQUE NOT NULL, salt TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0, invitation TEXT UNIQUE, expires INTEGER
);
CREATE TABLE agent_keys (
  id TEXT PRIMARY KEY, agentId TEXT NOT NULL REFERENCES agent_credentials(agentId) ON DELETE CASCADE,
  salt TEXT NOT NULL, publicKey TEXT NOT NULL, counter INTEGER NOT NULL
);
CREATE INDEX agent_key_owner ON agent_keys(agentId);
CREATE TABLE agent_totp (
  agentId TEXT PRIMARY KEY REFERENCES agent_credentials(agentId) ON DELETE CASCADE,
  salt TEXT NOT NULL, sealed TEXT NOT NULL, lastStep INTEGER NOT NULL
);
CREATE TABLE agent_checks (
  scope TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX agent_checks_expiry ON agent_checks(expires);
ALTER TABLE agent_sessions ADD COLUMN authenticatedAt INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_sessions ADD COLUMN payoutUntil INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_sessions ADD COLUMN uploadUntil INTEGER NOT NULL DEFAULT 0;
