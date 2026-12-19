CREATE TABLE IF NOT EXISTS inventory_guides (
  product TEXT NOT NULL,
  tradeNo TEXT NOT NULL,
  content TEXT NOT NULL,
  expiresOn TEXT,
  updatedAt INTEGER NOT NULL,
  PRIMARY KEY(product,tradeNo)
);
CREATE VIEW IF NOT EXISTS guided_inventory AS
  SELECT c.*,g.content AS guideText,g.expiresOn,
    CASE WHEN g.expiresOn < date('now','+8 hours') THEN 1 ELSE 0 END AS guideExpired
  FROM inventory_cards c LEFT JOIN inventory_guides g
  ON c.product=g.product AND c.tradeNo=g.tradeNo;
CREATE VIEW IF NOT EXISTS current_inventory AS
  SELECT * FROM guided_inventory WHERE guideExpired=0;
