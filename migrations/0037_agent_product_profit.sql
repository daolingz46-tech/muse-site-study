CREATE TABLE agent_product_rates (
  agentId TEXT NOT NULL REFERENCES agents(id),
  productKey TEXT NOT NULL,
  rateBps INTEGER NOT NULL CHECK(rateBps BETWEEN 0 AND 10000),
  updatedAt INTEGER NOT NULL,
  PRIMARY KEY(agentId,productKey)
);
ALTER TABLE agent_order_attribution ADD COLUMN rateBps INTEGER CHECK(rateBps BETWEEN 0 AND 10000);

-- Snapshot the catalog at cutover. Future products inherit the fixed default.
WITH catalog(productKey) AS (
  SELECT value FROM json_each('["museAccount","muse-token:300","muse-token:10","gpt:gmailAccount","gpt:mailCom","gpt:philippinesTopup","gpt:vietnamPlus30","gpt:geminiPro3m"]')
  UNION SELECT 'gpt:custom:' || id FROM custom_products WHERE active=1
)
INSERT INTO agent_product_rates(agentId,productKey,rateBps,updatedAt)
SELECT r.agentId,p.productKey,r.rateBps,r.updatedAt FROM agent_rates r CROSS JOIN catalog p;

-- Once credited, the ledger amount is authoritative even if cost is edited later.
CREATE VIEW agent_order_commissions AS
SELECT a.orderId,a.agentId,a.productKey,a.ruleVersion,a.createdAt,a.rateBps,
  CASE WHEN a.rateBps IS NULL THEN a.commissionCents
       WHEN l.amountCents IS NOT NULL THEN l.amountCents
       WHEN c.costCents >= 0 THEN CAST((MAX(0,o.amountCents-c.costCents)*a.rateBps+5000)/10000 AS INTEGER)
  END AS commissionCents
FROM agent_order_attribution a
JOIN orders o ON o.id=a.orderId
LEFT JOIN order_procurement_cost c ON c.orderId=a.orderId
LEFT JOIN agent_ledger l ON l.eventKey='commission:'||a.orderId;
