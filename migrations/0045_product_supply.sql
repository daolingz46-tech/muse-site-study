CREATE TABLE IF NOT EXISTS product_supply (
  productKey TEXT PRIMARY KEY,
  upstream INTEGER CHECK(upstream IN (0,1)),
  unitCents INTEGER CHECK(unitCents BETWEEN 0 AND 100000000),
  updatedAt INTEGER NOT NULL
);
INSERT OR IGNORE INTO product_supply(productKey,upstream,unitCents,updatedAt)
VALUES ('philippinesTopup',NULL,10500,0), ('museWarranty',0,NULL,0);
