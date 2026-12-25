ALTER TABLE orders ADD COLUMN paymentTailCents INTEGER CHECK(paymentTailCents BETWEEN 0 AND 9);
CREATE INDEX IF NOT EXISTS orders_payment_match ON orders(method,amountCents,createdAt);
