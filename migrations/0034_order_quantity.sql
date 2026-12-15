ALTER TABLE orders ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 10);
ALTER TABLE inventory_cards ADD COLUMN batchOrderId TEXT REFERENCES orders(id);
CREATE INDEX inventory_cards_batch_order ON inventory_cards(batchOrderId) WHERE batchOrderId IS NOT NULL;
