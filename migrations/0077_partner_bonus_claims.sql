-- A gift is an invitation, not an account. Keep only its digest until the
-- recipient verifies the mailbox. Paid sign-up remains independent.
CREATE TABLE partner_bonus_claims (
  orderId TEXT PRIMARY KEY REFERENCES orders(id),
  email TEXT NOT NULL COLLATE NOCASE,
  invitation TEXT UNIQUE,
  expires INTEGER,
  createdAt INTEGER NOT NULL,
  nextAttemptAt INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sentAt INTEGER,
  claimedAt INTEGER,
  revokedAt INTEGER
);
CREATE INDEX partner_bonus_pending ON partner_bonus_claims(email,createdAt)
  WHERE claimedAt IS NULL AND revokedAt IS NULL;
CREATE INDEX partner_bonus_delivery ON partner_bonus_claims(nextAttemptAt)
  WHERE sentAt IS NULL AND claimedAt IS NULL AND revokedAt IS NULL;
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
