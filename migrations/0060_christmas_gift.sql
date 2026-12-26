ALTER TABLE orders ADD COLUMN christmasGift INTEGER CHECK (christmasGift IS NULL OR christmasGift = 1 AND product = 'gpt' AND supplierPlan = 'vietnamPlus30' AND quantity = 1 AND amountCents = 6900);
CREATE UNIQUE INDEX orders_christmas_email ON orders(lower(target)) WHERE christmasGift = 1;
