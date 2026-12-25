CREATE TABLE IF NOT EXISTS product_promotions (
  productKey TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  endsAt INTEGER NOT NULL
);
