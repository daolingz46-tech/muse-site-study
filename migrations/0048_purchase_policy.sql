CREATE TABLE purchase_policy (
  currency TEXT PRIMARY KEY CHECK(currency IN ('CNY','USD')),
  paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
  perOrder INTEGER CHECK(perOrder >= 0),
  daily INTEGER CHECK(daily >= 0)
);
INSERT INTO purchase_policy(currency) VALUES ('CNY'),('USD');
CREATE TABLE purchase_reservations (
  orderId TEXT PRIMARY KEY,
  currency TEXT NOT NULL REFERENCES purchase_policy(currency),
  amount INTEGER NOT NULL CHECK(amount > 0),
  day TEXT NOT NULL
);
CREATE INDEX purchase_day ON purchase_reservations(currency,day);
CREATE INDEX IF NOT EXISTS audit_order_action_time ON audit(orderId,action,createdAt);
CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits(expiresAt);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expiresAt);
CREATE INDEX IF NOT EXISTS pending_expiry ON orders(expiresAt) WHERE status='pending';
