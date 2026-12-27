CREATE TABLE paid_partners (
  agentId TEXT PRIMARY KEY REFERENCES agent_partners(agentId),
  orderId TEXT NOT NULL UNIQUE REFERENCES orders(id),
  tier TEXT NOT NULL,
  rateBps INTEGER NOT NULL,
  createdAt INTEGER NOT NULL,
  CHECK ((tier='partner-basic' AND rateBps=4000) OR
         (tier='partner-pro' AND rateBps=6000) OR
         (tier='partner-max' AND rateBps=8000))
);
CREATE INDEX partner_checkout_email ON orders(target,status) WHERE product='partner';
