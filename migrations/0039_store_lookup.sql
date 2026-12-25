CREATE TABLE store_navigation (
  id INTEGER PRIMARY KEY CHECK(id=1),
  tabs TEXT NOT NULL
);
CREATE TABLE order_email_challenges (
  emailHash TEXT PRIMARY KEY,
  codeHash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  issuedAt INTEGER NOT NULL
);
CREATE INDEX order_email_issued ON order_email_challenges(issuedAt);
CREATE INDEX order_email_history ON orders(lower(CASE WHEN product='muse-token' THEN contactEmail ELSE target END),createdAt DESC);
