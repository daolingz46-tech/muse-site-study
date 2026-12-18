-- The partner remains the only ledger payee. Membership is permanent.
CREATE TABLE agent_partners (
  agentId TEXT PRIMARY KEY REFERENCES agents(id),
  createdAt INTEGER NOT NULL
);
CREATE TABLE agent_team (
  memberId TEXT PRIMARY KEY REFERENCES agents(id),
  partnerId TEXT NOT NULL REFERENCES agent_partners(agentId),
  CHECK (partnerId <> memberId)
);
CREATE INDEX agent_team_partner ON agent_team(partnerId);
CREATE TABLE agent_team_rules (
  memberId TEXT NOT NULL REFERENCES agent_team(memberId),
  productKey TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('fixed','percent')),
  value INTEGER NOT NULL CHECK(value >= 0 AND (mode='fixed' OR value<=10000)),
  updatedAt INTEGER NOT NULL,
  PRIMARY KEY(memberId,productKey)
);
ALTER TABLE agent_order_attribution ADD COLUMN memberId TEXT REFERENCES agent_team(memberId);
ALTER TABLE agent_order_attribution ADD COLUMN splitMode TEXT;
ALTER TABLE agent_order_attribution ADD COLUMN splitValue INTEGER;
CREATE INDEX attribution_member ON agent_order_attribution(memberId,createdAt);
CREATE VIEW active_agent_links AS
  SELECT a.id,a.name,a.referralCode,t.partnerId,COALESCE(t.partnerId,a.id) AS payeeId,
    CASE WHEN p.agentId IS NULL THEN 0 ELSE 1 END AS isPartner
  FROM agents a LEFT JOIN agent_team t ON t.memberId=a.id
  LEFT JOIN agent_partners p ON p.agentId=a.id
  WHERE a.status='active' AND (t.memberId IS NULL OR EXISTS(
    SELECT 1 FROM agents parent WHERE parent.id=t.partnerId AND parent.status='active'
  ));
CREATE VIEW agent_team_splits AS
  SELECT x.orderId,x.memberId,x.splitMode,x.splitValue,m.name AS memberName,
    CASE WHEN x.splitMode='fixed' THEN MIN(c.commissionCents,x.splitValue*o.quantity)
         WHEN x.splitMode='percent' THEN CAST((c.commissionCents*x.splitValue+5000)/10000 AS INTEGER)
         ELSE 0 END AS memberCents
  FROM agent_order_attribution x
  JOIN agent_order_commissions c ON c.orderId=x.orderId
  JOIN orders o ON o.id=x.orderId JOIN agents m ON m.id=x.memberId;
