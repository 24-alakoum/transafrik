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
      .select('plate, trip_id, trips!inner(departure_date)')
      .eq('company_id', userData.company_id)
      .gte('trips.departure_date', yearStart)
      .lte('trips.departure_date', yearEnd)

    if (statsError) throw statsError

    // Les voyages créés avant cette fonctionnalité ne disposent pas forcément
    // d'une entrée trip_trucks : on inclut donc aussi leur camion principal.
    const { data: ownTrips } = await supabase
      .from('trips')
      .select('id, reference, origin, destination, departure_date, status, truck_id, trucks(plate, brand)')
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

    return NextResponse.json({
      data: Array.from(entriesByPlate.values()),
      year,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
