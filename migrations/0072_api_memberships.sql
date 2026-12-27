CREATE TABLE api_membership_orders (
  orderId TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  tier TEXT NOT NULL,
  rateBps INTEGER NOT NULL,
  applicant TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('独立网站','移动应用','正在搭建')),
  intro TEXT NOT NULL,
  applicationId TEXT UNIQUE REFERENCES partner_applications(id),
  CHECK ((tier='api-basic' AND rateBps=4500) OR
         (tier='api-pro' AND rateBps=6500) OR
         (tier='api-max' AND rateBps=8500))
);
