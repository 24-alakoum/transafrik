ALTER TABLE trip_events
  ADD COLUMN IF NOT EXISTS driver_name TEXT;

CREATE INDEX IF NOT EXISTS idx_trip_events_driver_timeline
  ON trip_events (trip_id, driver_name, event_date, event_time);
