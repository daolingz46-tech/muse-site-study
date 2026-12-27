CREATE TABLE agent_removals (
  agentId TEXT PRIMARY KEY REFERENCES agents(id),
  operation TEXT NOT NULL UNIQUE,
  removedAt INTEGER NOT NULL
);
ALTER TABLE partner_applications ADD COLUMN removedAt INTEGER;
DROP INDEX applications_one_member;
CREATE UNIQUE INDEX applications_one_member ON partner_applications(email)
  WHERE status='approved' AND removedAt IS NULL;
