ALTER TABLE traffic_visits ADD COLUMN visitorId TEXT;
ALTER TABLE traffic_visits ADD COLUMN pageViews INTEGER;
CREATE INDEX traffic_visits_visitor_time ON traffic_visits(visitorId, createdAt) WHERE visitorId IS NOT NULL;
