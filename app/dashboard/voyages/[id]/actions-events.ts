'use server'

import { createClient } from '@/lib/supabase/server'
import { logAudit } from '@/lib/audit'
import { z } from 'zod'
import { revalidatePath } from 'next/cache'

// ── Schema validation ─────────────────────────────────────────────────────────

export const tripEventSchema = z.object({
  event_type: z.enum([
    'departure',
    'checkpoint',
    'port_arrival',
    'customs_start',
    'customs_end',
    'port_departure',
    'incident',
    'detention_start',
    'detention_end',
    'demurrage_start',
    'demurrage_end',
    'delivery',
    'return',
    'note',
  ]),
  location: z.string().max(200).optional().nullable(),
  event_date: z.string().min(1, 'Date requise'),
  event_time: z.string().optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  amount_fcfa: z.coerce.number().min(0).optional().nullable(),
  days_count: z.coerce.number().min(0).optional().nullable(),
  is_billable: z.boolean().default(false),
})

export type TripEventInput = z.infer<typeof tripEventSchema>

// ── Labels lisibles ──────────────────────────────────────────────────────────

export const EVENT_TYPE_LABELS: Record<string, string> = {
  departure: 'Départ',
  checkpoint: 'Point de contrôle',
  port_arrival: 'Arrivée au port',
  customs_start: 'Début dédouanement',
  customs_end: 'Fin dédouanement',
  port_departure: 'Sortie du port',
  incident: 'Incident / Panne',
  detention_start: 'Début détention',
  detention_end: 'Fin détention',
  demurrage_start: 'Début surestaries',
  demurrage_end: 'Fin surestaries',
  delivery: 'Livraison client',
  return: 'Retour Bamako',
  note: 'Note libre',
}

// ── Actions ──────────────────────────────────────────────────────────────────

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
