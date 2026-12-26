CREATE UNIQUE INDEX IF NOT EXISTS orders_active_gift_email ON orders(lower(target))
WHERE christmasGift=1 AND (paidAt IS NOT NULL OR status IN ('pending','reported'));
DROP INDEX IF EXISTS orders_christmas_email;
