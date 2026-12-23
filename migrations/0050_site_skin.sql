CREATE TABLE IF NOT EXISTS site_skin (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  skin TEXT NOT NULL CHECK (skin IN ('classic', 'goat')),
  revision INTEGER NOT NULL CHECK (revision > 0)
);
INSERT OR IGNORE INTO site_skin (id, skin, revision) VALUES (1, 'goat', 1);
