CREATE TABLE IF NOT EXISTS product_sale_holds (
  productKey TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK(state IN ('soldOut','paused')),
  updatedAt INTEGER NOT NULL
);
