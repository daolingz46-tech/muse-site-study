CREATE TABLE IF NOT EXISTS order_vibe_pay (
  orderId TEXT PRIMARY KEY REFERENCES orders(id),
  outProductId TEXT NOT NULL,
  externalBuyerId TEXT NOT NULL,
  decision TEXT NOT NULL,
  purchaseUrl TEXT,
  purchaseQrCode TEXT,
  lastCheckedAt INTEGER NOT NULL,
  confirmedAt INTEGER,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS order_vibe_pay_buyer ON order_vibe_pay(outProductId, externalBuyerId);
CREATE INDEX IF NOT EXISTS order_vibe_pay_pending ON order_vibe_pay(confirmedAt, lastCheckedAt);
