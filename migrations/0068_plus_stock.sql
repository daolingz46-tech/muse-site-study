CREATE TABLE plus_stock_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1))
);
INSERT INTO plus_stock_settings(id) VALUES(1);
CREATE TABLE plus_stock (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch TEXT NOT NULL,
  position INTEGER NOT NULL,
  cost INTEGER NOT NULL CHECK(cost>=0),
  createdAt INTEGER NOT NULL,
  orderId TEXT REFERENCES orders(id),
  usedAt INTEGER,
  extra INTEGER,
  UNIQUE(batch,position)
);
CREATE INDEX plus_stock_order ON plus_stock(orderId,id);
