'use server'

import { createClient } from '@/lib/supabase/server'
import { logAudit } from '@/lib/audit'
import { tripEventSchema } from '@/lib/validations/trip-event'
import { revalidatePath } from 'next/cache'

// ── Actions ──────────────────────────────────────────────────────────────────

async function validateTripTruck(
  supabase: any,
  tripTruckId: string | null | undefined,
  tripId: string,
  companyId: string
) {
  if (!tripTruckId) return true

  const { data: tripTruck } = await supabase
    .from('trip_trucks')
    .select('id')
    .eq('id', tripTruckId)
    .eq('trip_id', tripId)
    .eq('company_id', companyId)
    .maybeSingle()

  return Boolean(tripTruck)
}

export async function createTripEventAction(tripId: string, formData: unknown) {
  try {
    const parsed = tripEventSchema.safeParse(formData)
    if (!parsed.success) {
      return { success: false, error: parsed.error.flatten().fieldErrors }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, error: { _global: 'Non autorisé' } }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) {
      return { success: false, error: { _global: 'Compagnie introuvable' } }
    }

    const { data: trip } = await supabase
      .from('trips')
      .select('id, status')
      .eq('id', tripId)
      .eq('company_id', userData.company_id)
      .maybeSingle() as any

    if (!trip) return { success: false, error: { _global: 'Voyage introuvable' } }
    if (['delivered', 'cancelled'].includes(trip.status)) {
      return { success: false, error: { _global: 'Ce voyage est clôturé et ne peut plus être modifié' } }
    }

    if (!await validateTripTruck(supabase, parsed.data.trip_truck_id, tripId, userData.company_id)) {
      return { success: false, error: { _global: 'Camion invalide pour ce voyage' } }
    }

    const { data: event, error } = await (supabase.from('trip_events') as any).insert({
      ...parsed.data,
      trip_id: tripId,
      company_id: userData?.company_id,
      created_by: user.id,
    }).select('id').single()

    if (error) return { success: false, error: { _global: error.message } }

    await logAudit({
      userId: user.id,
      companyId: userData?.company_id ?? '',
      action: 'CREATE_TRIP_EVENT',
      resource: 'trip_events',
      resourceId: event?.id,
    })

    revalidatePath(`/dashboard/voyages/${tripId}`)
    revalidatePath(`/api/data/voyages/${tripId}/events`)
    return { success: true, eventId: event?.id }
  } catch (err) {
    console.error('[createTripEventAction]', err)
    return { success: false, error: { _global: 'Erreur inattendue' } }
  }
}

export async function updateTripEventAction(
  eventId: string,
  tripId: string,
  formData: unknown
) {
  try {
    const parsed = tripEventSchema.safeParse(formData)
    if (!parsed.success) {
      return { success: false, error: parsed.error.flatten().fieldErrors }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, error: { _global: 'Non autorisé' } }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) {
      return { success: false, error: { _global: 'Compagnie introuvable' } }
    }

    const { data: trip } = await supabase
      .from('trips')
      .select('id, status')
      .eq('id', tripId)
      .eq('company_id', userData.company_id)
      .maybeSingle() as any

    if (!trip) return { success: false, error: { _global: 'Voyage introuvable' } }
    if (['delivered', 'cancelled'].includes(trip.status)) {
      return { success: false, error: { _global: 'Ce voyage est clôturé et ne peut plus être modifié' } }
    }

    if (!await validateTripTruck(supabase, parsed.data.trip_truck_id, tripId, userData.company_id)) {
      return { success: false, error: { _global: 'Camion invalide pour ce voyage' } }
    }

    const { error } = await (supabase.from('trip_events') as any)
      .update({ ...parsed.data })
      .eq('id', eventId)
      .eq('trip_id', tripId)
      .eq('company_id', userData?.company_id)

    if (error) return { success: false, error: { _global: error.message } }

    await logAudit({
      userId: user.id,
      companyId: userData?.company_id ?? '',
      action: 'UPDATE_TRIP_EVENT',
      resource: 'trip_events',
      resourceId: eventId,
    })

    revalidatePath(`/dashboard/voyages/${tripId}`)
    revalidatePath(`/api/data/voyages/${tripId}/events`)
    return { success: true }
  } catch (err) {
    console.error('[updateTripEventAction]', err)
    return { success: false, error: { _global: 'Erreur inattendue' } }
  }
}

export async function deleteTripEventAction(eventId: string, tripId: string) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, error: 'Non autorisé' }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) {
      return { success: false, error: 'Compagnie introuvable' }
    }

    const { data: trip } = await supabase
      .from('trips')
      .select('id, status')
      .eq('id', tripId)
      .eq('company_id', userData.company_id)
      .maybeSingle() as any

    if (!trip) return { success: false, error: 'Voyage introuvable' }
    if (['delivered', 'cancelled'].includes(trip.status)) {
      return { success: false, error: 'Ce voyage est clôturé et ne peut plus être modifié' }
    }

    const { error } = await supabase
      .from('trip_events')
      .delete()
      .eq('id', eventId)
      .eq('trip_id', tripId)
      .eq('company_id', userData?.company_id) as any

    if (error) return { success: false, error: error.message }

    await logAudit({
      userId: user.id,
      companyId: userData?.company_id ?? '',
      action: 'DELETE_TRIP_EVENT',
      resource: 'trip_events',
      resourceId: eventId,
    })

    revalidatePath(`/dashboard/voyages/${tripId}`)
    revalidatePath(`/api/data/voyages/${tripId}/events`)
    return { success: true }
  } catch (err) {
    console.error('[deleteTripEventAction]', err)
    return { success: false, error: 'Erreur inattendue' }
  }
}
