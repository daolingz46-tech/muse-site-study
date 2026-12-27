-- Store-specific account names are configured privately, outside source control.
CREATE TABLE IF NOT EXISTS business_excluded_accounts (
  localPart TEXT PRIMARY KEY COLLATE NOCASE
);
CREATE VIEW IF NOT EXISTS business_orders AS
WITH addresses AS (
  SELECT id,lower(trim(CASE WHEN product='muse-token' THEN coalesce(contactEmail,'') ELSE target END)) AS addr
  FROM orders
), parts AS (
  SELECT id, substr(addr,1,instr(addr,'@')-1) AS account, substr(addr,instr(addr,'@')+1) AS domain
  FROM addresses WHERE instr(addr,'@')>0
)
SELECT o.* FROM orders o WHERE NOT EXISTS (
  SELECT 1 FROM parts p WHERE p.id=o.id AND (
    substr(account,1,instr(account||'+','+')-1) IN (SELECT localPart FROM business_excluded_accounts)
    OR domain IN ('example.com','example.net','example.org','explm.com')
    OR domain LIKE '%.test' OR domain LIKE '%.invalid'
    OR account='explm' OR (account GLOB 'explm[0-9]*' AND substr(account,6) NOT GLOB '*[^0-9]*')
  )
);
