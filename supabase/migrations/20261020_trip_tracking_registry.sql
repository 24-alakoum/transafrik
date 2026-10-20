-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- Suivi opérationnel des voyages et registre des véhicules
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

CREATE TABLE IF NOT EXISTS trip_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'departure', 'checkpoint', 'port_arrival', 'customs_start', 'customs_end',
    'port_departure', 'incident', 'detention_start', 'detention_end',
    'demurrage_start', 'demurrage_end', 'delivery', 'return', 'note'
  )),
  location TEXT,
  event_date DATE NOT NULL,
  event_time TIME,
  description TEXT,
  amount_fcfa NUMERIC(15,2) CHECK (amount_fcfa >= 0),
  days_count INTEGER CHECK (days_count >= 0),
  is_billable BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trip_trucks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  truck_id UUID REFERENCES trucks(id) ON DELETE SET NULL,
  plate TEXT NOT NULL,
  is_own_truck BOOLEAN NOT NULL DEFAULT true,
  driver_name TEXT,
  driver_phone TEXT,
  transport_company TEXT,
  cargo_description TEXT,
  cargo_weight_kg NUMERIC(10,2) CHECK (cargo_weight_kg >= 0),
  bl_references TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(trip_id, plate)
);

CREATE TABLE IF NOT EXISTS vehicle_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plate TEXT NOT NULL,
  truck_id UUID REFERENCES trucks(id) ON DELETE SET NULL,
  is_own_truck BOOLEAN NOT NULL DEFAULT false,
  brand TEXT,
  transport_company TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  trip_count INTEGER NOT NULL DEFAULT 1 CHECK (trip_count >= 0),
  UNIQUE(company_id, plate)
);

ALTER TABLE trip_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_trucks ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_registry ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company isolation for trip_events" ON trip_events;
CREATE POLICY "Company isolation for trip_events" ON trip_events
  FOR ALL USING (company_id = public.auth_company_id())
  WITH CHECK (company_id = public.auth_company_id());

DROP POLICY IF EXISTS "Company isolation for trip_trucks" ON trip_trucks;
CREATE POLICY "Company isolation for trip_trucks" ON trip_trucks
  FOR ALL USING (company_id = public.auth_company_id())
  WITH CHECK (company_id = public.auth_company_id());

DROP POLICY IF EXISTS "Company isolation for vehicle_registry" ON vehicle_registry;
CREATE POLICY "Company isolation for vehicle_registry" ON vehicle_registry
  FOR ALL USING (company_id = public.auth_company_id())
  WITH CHECK (company_id = public.auth_company_id());

CREATE INDEX IF NOT EXISTS idx_trip_events_trip_timeline
  ON trip_events (trip_id, event_date, event_time);
CREATE INDEX IF NOT EXISTS idx_trip_trucks_company_plate
  ON trip_trucks (company_id, plate);
CREATE INDEX IF NOT EXISTS idx_vehicle_registry_company_activity
  ON vehicle_registry (company_id, last_seen_at DESC);
