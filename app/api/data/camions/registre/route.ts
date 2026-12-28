import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * GET /api/data/camions/registre
 * Registre global de tous les véhicules avec stats annuelles
 */
export async function GET(req: Request) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(req.url)
    const requestedYear = searchParams.get('year')
    const currentYear = new Date().getFullYear()
    const year = requestedYear && /^\d{4}$/.test(requestedYear) ? requestedYear : String(currentYear)
    const yearStart = `${year}-01-01`
    const yearEnd = `${year}-12-31`

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
    }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) {
      return NextResponse.json({ error: 'Compagnie introuvable' }, { status: 403 })
    }

    // Récupérer tous les camions du registre
    const { data: registry, error: regError } = await (supabase
      .from('vehicle_registry') as any)
      .select('*')
      .eq('company_id', userData.company_id)
      .order('trip_count', { ascending: false })

    if (regError) throw regError

    // Comptabiliser les camions explicitement associés à un voyage de l'année.
    const { data: yearTripTrucks, error: statsError } = await (supabase
      .from('trip_trucks') as any)
      .select(`
        *,
        trips!inner(
          id,
          reference,
          origin,
          destination,
          departure_date,
          port_departure_date,
          arrival_date,
          clients(name)
        )
      `)
      .eq('company_id', userData.company_id)
      .gte('trips.departure_date', yearStart)
      .lte('trips.departure_date', yearEnd)

    if (statsError) throw statsError

    // Les voyages créés avant cette fonctionnalité ne disposent pas forcément
    // d'une entrée trip_trucks : on inclut donc aussi leur camion principal.
    const { data: ownTrips } = await supabase
      .from('trips')
      .select('id, reference, origin, destination, departure_date, port_departure_date, arrival_date, status, truck_id, trucks(plate, brand)')
      .eq('company_id', userData.company_id)
      .gte('departure_date', yearStart)
      .lte('departure_date', yearEnd) as any

    const entriesByPlate = new Map<string, any>()
    for (const entry of registry || []) {
      entriesByPlate.set(entry.plate, { ...entry, year_trip_count: 0 })
    }

    const tripTruckKeys = new Set<string>()
    for (const entry of yearTripTrucks || []) {
      const plate = entry.plate?.trim().toUpperCase()
      if (!plate) continue
      tripTruckKeys.add(`${entry.trip_id}:${plate}`)
      const registryEntry = entriesByPlate.get(plate)
      if (registryEntry) {
        registryEntry.year_trip_count += 1
      }
    }

    for (const trip of ownTrips || []) {
      const truck = Array.isArray(trip.trucks) ? trip.trucks[0] : trip.trucks
      const plate = truck?.plate?.trim().toUpperCase()
      if (!plate || tripTruckKeys.has(`${trip.id}:${plate}`)) continue

      const registryEntry = entriesByPlate.get(plate)
      if (registryEntry) {
        registryEntry.year_trip_count += 1
      } else {
        entriesByPlate.set(plate, {
          id: `truck-${trip.truck_id || plate}`,
          plate,
          is_own_truck: true,
          brand: truck?.brand || null,
          transport_company: null,
          first_seen_at: trip.departure_date,
          last_seen_at: trip.departure_date,
          trip_count: 0,
          year_trip_count: 1,
        })
      }
    }

    const journeys = (yearTripTrucks || []).map((entry: any) => {
      const trip = Array.isArray(entry.trips) ? entry.trips[0] : entry.trips
      const tripClient = Array.isArray(trip?.clients) ? trip.clients[0] : trip?.clients
      return {
        id: entry.id,
        trip_id: entry.trip_id,
        trip_reference: trip?.reference || '-',
        departure_date: trip?.departure_date || null,
        port_departure_date: trip?.port_departure_date || null,
        arrival_date: trip?.arrival_date || null,
        origin: trip?.origin || '-',
        destination: trip?.destination || '-',
        plate: entry.plate,
        is_own_truck: entry.is_own_truck,
        transport_company: entry.transport_company,
        driver_name: entry.driver_name,
        driver_phone: entry.driver_phone,
        cargo_description: entry.cargo_description,
        cargo_weight_kg: entry.cargo_weight_kg,
        bl_references: entry.bl_references,
        client_name: entry.client_name || tripClient?.name || null,
        loading_location: entry.loading_location,
        unloading_date: entry.unloading_date,
        is_external_bl: entry.is_external_bl,
      }
    })

    for (const trip of ownTrips || []) {
      const truck = Array.isArray(trip.trucks) ? trip.trucks[0] : trip.trucks
      const plate = truck?.plate?.trim().toUpperCase()
      if (!plate || tripTruckKeys.has(`${trip.id}:${plate}`)) continue

      journeys.push({
        id: `legacy-${trip.id}:${plate}`,
        trip_id: trip.id,
        trip_reference: trip.reference || '-',
        departure_date: trip.departure_date || null,
        port_departure_date: trip.port_departure_date || null,
        arrival_date: trip.arrival_date || null,
        origin: trip.origin || '-',
        destination: trip.destination || '-',
        plate,
        is_own_truck: true,
        transport_company: null,
        driver_name: null,
        driver_phone: null,
        cargo_description: null,
        cargo_weight_kg: null,
        bl_references: null,
        client_name: null,
        loading_location: null,
        unloading_date: null,
        is_external_bl: false,
      })
    }

    return NextResponse.json({
      data: Array.from(entriesByPlate.values()),
      journeys,
      year,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
