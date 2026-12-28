-- Keep existing contracts and allow verified free signups without a payment order.
CREATE TABLE next_paid_partners (
  agentId TEXT PRIMARY KEY REFERENCES agent_partners(agentId),
  orderId TEXT UNIQUE REFERENCES orders(id),
  tier TEXT NOT NULL,
  rateBps INTEGER NOT NULL,
  createdAt INTEGER NOT NULL,
  CHECK ((tier='partner-basic' AND rateBps IN (2000,4000)) OR
         (tier='partner-pro' AND rateBps IN (4000,6000)) OR
         (tier='partner-max' AND rateBps IN (6500,8000)))
);
INSERT INTO next_paid_partners(agentId,orderId,tier,rateBps,createdAt)
  SELECT agentId,orderId,tier,rateBps,createdAt FROM paid_partners;
DROP VIEW eligible_partner_bonuses;
DROP TABLE paid_partners;
ALTER TABLE next_paid_partners RENAME TO paid_partners;
CREATE VIEW eligible_partner_bonuses AS
  SELECT b.orderId,b.email,b.invitation,b.expires,b.createdAt,b.nextAttemptAt,b.attempts,b.sentAt,o.amountCents
  FROM partner_bonus_claims b JOIN orders o ON o.id=b.orderId
  WHERE b.claimedAt IS NULL AND b.revokedAt IS NULL
    AND o.product!='partner' AND o.amountCents-coalesce(o.paymentTailCents,0)>10000 AND o.quantity>0
    AND o.paidAt IS NOT NULL AND o.status IN ('processing','complete')
    AND lower(trim(coalesce(nullif(o.contactEmail,''),o.target)))=b.email
    AND NOT EXISTS (SELECT 1 FROM commission_controls c WHERE c.orderId=b.orderId AND c.state IN ('hold','refunded'))
    AND NOT EXISTS (SELECT 1 FROM agent_email e WHERE e.email=b.email)
    AND NOT EXISTS (SELECT 1 FROM partner_applications p WHERE p.email=b.email AND p.kind='promotion' AND p.status IN ('pending','approved'))
    AND NOT EXISTS (SELECT 1 FROM paid_partners p WHERE p.orderId=b.orderId);
