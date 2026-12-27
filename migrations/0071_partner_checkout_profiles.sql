CREATE TABLE partner_checkout_profiles (
  orderId TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  applicant TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('社群','内容平台','个人网站')),
  intro TEXT NOT NULL
);
