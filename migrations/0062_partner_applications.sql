CREATE TABLE IF NOT EXISTS partner_applications (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('promotion','api')),
  applicant TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  channel TEXT NOT NULL,
  intro TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','handled')),
  reviewedAt INTEGER,
  memberId TEXT UNIQUE REFERENCES agent_team(memberId),
  mailState TEXT CHECK(mailState IN ('sending','sent','failed')),
  mailAt INTEGER,
  attempt TEXT,
  credentialSalt TEXT,
  CHECK(status!='approved' OR (kind='promotion' AND memberId IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS applications_queue ON partner_applications(status,createdAt);
CREATE UNIQUE INDEX IF NOT EXISTS applications_one_member ON partner_applications(email) WHERE status='approved';
