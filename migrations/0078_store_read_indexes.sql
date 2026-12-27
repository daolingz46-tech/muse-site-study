-- Date range scans for the store report, receipt totals and sales counts.
CREATE INDEX IF NOT EXISTS orders_paid_reporting ON orders(paidAt, status) WHERE paidAt IS NOT NULL;
CREATE INDEX IF NOT EXISTS agent_bonus_history ON agent_audit(agentId)
  WHERE action='membership_bonus_reversed';
CREATE INDEX IF NOT EXISTS traffic_known_touch ON traffic_visits(visitorId,createdAt,id)
  WHERE visitorId IS NOT NULL AND (channel!='unknown' OR agentId IS NOT NULL);
