ALTER TABLE product_supply ADD COLUMN fixedCost INTEGER NOT NULL DEFAULT 0 CHECK(fixedCost IN (0,1));
-- Keep the built-in top-up estimate provisional until explicitly saved.
UPDATE product_supply SET fixedCost=1 WHERE unitCents IS NOT NULL
  AND NOT (productKey='philippinesTopup' AND unitCents=10500);
