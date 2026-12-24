ALTER TABLE trip_trucks
  ADD COLUMN IF NOT EXISTS client_name TEXT,
  ADD COLUMN IF NOT EXISTS loading_location TEXT,
  ADD COLUMN IF NOT EXISTS unloading_date DATE,
  ADD COLUMN IF NOT EXISTS is_external_bl BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_trip_trucks_registry_details
  ON trip_trucks (company_id, trip_id, plate, unloading_date);
