ALTER TABLE orders ADD COLUMN partnerGift INTEGER CHECK (
  partnerGift IS NULL OR (
    partnerGift = 1 AND product = 'partner' AND supplierPlan = 'partner-basic'
    AND quantity = 1 AND amountCents = 490
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS orders_active_partner_gift_email ON orders(lower(target))
WHERE partnerGift=1 AND (paidAt IS NOT NULL OR status IN ('pending','reported'));
