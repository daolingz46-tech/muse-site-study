-- Owner-supplied address for legacy agents or an additional personal mailbox.
CREATE TABLE IF NOT EXISTS agent_self_email (
  agentId TEXT PRIMARY KEY REFERENCES agents(id),
  email TEXT NOT NULL,
  updatedAt INTEGER NOT NULL
);

-- Separate from attribution: no payable commission, split or settlement hold.
CREATE TABLE IF NOT EXISTS agent_self_orders (
  orderId TEXT PRIMARY KEY REFERENCES orders(id),
  promoterId TEXT NOT NULL REFERENCES agents(id),
  reason TEXT NOT NULL CHECK(reason IN ('session','email'))
);
