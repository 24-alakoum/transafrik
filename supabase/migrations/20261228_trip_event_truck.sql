ALTER TABLE trip_events
  ADD COLUMN IF NOT EXISTS trip_truck_id UUID REFERENCES trip_trucks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_trip_events_truck_timeline
  ON trip_events (trip_truck_id, event_date, event_time);
