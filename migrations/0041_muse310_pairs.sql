CREATE TABLE IF NOT EXISTS muse310_pairs (
  inventoryId TEXT PRIMARY KEY REFERENCES inventory_cards(id),
  orderId TEXT NOT NULL REFERENCES orders(id),
  position INTEGER NOT NULL,
  cdk TEXT NOT NULL UNIQUE,
  redeemUrl TEXT NOT NULL,
  UNIQUE(orderId, position)
);
