CREATE TABLE partner_bonus_mail (
  id TEXT PRIMARY KEY,
  applicationId TEXT NOT NULL UNIQUE REFERENCES partner_applications(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  html TEXT NOT NULL,
  text TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  nextAttemptAt INTEGER NOT NULL,
  sentAt INTEGER,
  lastError TEXT
);
CREATE INDEX partner_bonus_mail_queue ON partner_bonus_mail(sentAt,nextAttemptAt);
