CREATE TABLE IF NOT EXISTS security_push_devices (
  endpoint TEXT PRIMARY KEY REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS security_push_queue (
  kind TEXT NOT NULL CHECK(kind IN ('login','purchase')),
  windowEnd INTEGER NOT NULL,
  endpoint TEXT NOT NULL REFERENCES security_push_devices(endpoint) ON DELETE CASCADE,
  nextAttemptAt INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(kind,windowEnd,endpoint)
);
