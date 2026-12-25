CREATE TABLE IF NOT EXISTS muse_cdk_issues (
  fingerprint TEXT PRIMARY KEY,
  orderId TEXT NOT NULL REFERENCES orders(id)
);
