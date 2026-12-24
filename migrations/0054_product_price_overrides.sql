CREATE TABLE IF NOT EXISTS product_price_overrides (
  productKey TEXT PRIMARY KEY,
  priceCents INTEGER NOT NULL CHECK(priceCents BETWEEN 1 AND 100000000),
  updatedAt INTEGER NOT NULL
);
