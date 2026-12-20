CREATE TABLE IF NOT EXISTS plus_restock (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  checked_day TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('checking','unavailable','error','restored'))
);
