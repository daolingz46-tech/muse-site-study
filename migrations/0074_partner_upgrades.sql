CREATE TABLE partner_upgrades (
  orderId TEXT PRIMARY KEY REFERENCES orders(id),
  agentId TEXT NOT NULL REFERENCES agents(id),
  fromTier TEXT NOT NULL CHECK (fromTier IN ('partner-basic','partner-pro')),
  toTier TEXT NOT NULL CHECK (toTier IN ('partner-basic','partner-pro','partner-max')),
  appliedAt INTEGER
);
CREATE INDEX partner_upgrade_agent ON partner_upgrades(agentId,appliedAt);
