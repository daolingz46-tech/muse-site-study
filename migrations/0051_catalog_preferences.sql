CREATE TABLE IF NOT EXISTS catalog_display_order (
  section TEXT PRIMARY KEY,
  orderedKeys TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS owner_supply_notes (
  productKey TEXT PRIMARY KEY,
  note TEXT NOT NULL
);
