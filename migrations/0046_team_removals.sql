-- Retain the membership referenced by attribution and historical commissions.
CREATE TABLE IF NOT EXISTS agent_team_removals (
  memberId TEXT PRIMARY KEY REFERENCES agent_team(memberId),
  removedAt INTEGER NOT NULL
);
