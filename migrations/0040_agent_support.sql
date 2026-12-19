CREATE TABLE IF NOT EXISTS agent_support (
  agentId TEXT PRIMARY KEY REFERENCES agents(id),
  wechat TEXT NOT NULL,
  qq TEXT NOT NULL,
  qrKey TEXT UNIQUE,
  qrData TEXT
);
