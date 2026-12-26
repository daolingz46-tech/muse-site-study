CREATE TABLE partner_applications_direct (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('promotion','api')),
  applicant TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  channel TEXT NOT NULL,
  intro TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','handled')),
  reviewedAt INTEGER,
  memberId TEXT UNIQUE REFERENCES agents(id),
  mailState TEXT CHECK(mailState IN ('sending','sent','failed')),
  mailAt INTEGER,
  attempt TEXT,
  credentialSalt TEXT,
  CHECK(status!='approved' OR (kind='promotion' AND memberId IS NOT NULL))
);
INSERT INTO partner_applications_direct SELECT * FROM partner_applications;
DROP TABLE partner_applications;
ALTER TABLE partner_applications_direct RENAME TO partner_applications;
CREATE INDEX IF NOT EXISTS applications_queue ON partner_applications(status,createdAt);
CREATE UNIQUE INDEX IF NOT EXISTS applications_one_member ON partner_applications(email) WHERE status='approved';
