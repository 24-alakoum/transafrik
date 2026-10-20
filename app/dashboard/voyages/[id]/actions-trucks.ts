'use server'

import { createClient } from '@/lib/supabase/server'
import { logAudit } from '@/lib/audit'
import { z } from 'zod'
import { revalidatePath } from 'next/cache'

// ── Schema ────────────────────────────────────────────────────────────────────

export const tripTruckSchema = z.object({
  plate: z.string().min(2, 'Immatriculation requise').max(20),
  is_own_truck: z.boolean().default(false),
  driver_name: z.string().max(150).optional().nullable(),
  driver_phone: z.string().max(30).optional().nullable(),
  transport_company: z.string().max(150).optional().nullable(),
  cargo_description: z.string().max(500).optional().nullable(),
  cargo_weight_kg: z.coerce.number().min(0).optional().nullable(),
  bl_references: z.string().max(500).optional().nullable(),
})

export type TripTruckInput = z.infer<typeof tripTruckSchema>

// ── Actions ──────────────────────────────────────────────────────────────────

/**
 * Ajoute un camion (propre ou tiers) à un voyage et met à jour le registre global.
 */
export async function addTripTruckAction(tripId: string, formData: unknown) {
  try {
    const parsed = tripTruckSchema.safeParse(formData)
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

    const companyId = userData?.company_id
    if (!companyId) return { success: false, error: { _global: 'Compagnie introuvable' } }

    const { data: trip } = await supabase
      .from('trips')
      .select('id, status')
      .eq('id', tripId)
      .eq('company_id', companyId)
      .maybeSingle() as any

    if (!trip) return { success: false, error: { _global: 'Voyage introuvable' } }
    if (['delivered', 'cancelled'].includes(trip.status)) {
      return { success: false, error: { _global: 'Ce voyage est clôturé et ne peut plus être modifié' } }
    }

    const plateUpper = parsed.data.plate.trim().toUpperCase()

    // Chercher si ce camion est dans notre flotte
    let truckId: string | null = null
    if (parsed.data.is_own_truck) {
      const { data: existingTruck } = await supabase
        .from('trucks')
        .select('id')
        .eq('company_id', companyId)
        .eq('plate', plateUpper)
        .maybeSingle() as any
      if (!existingTruck) {
        return { success: false, error: { _global: 'Ce camion ne figure pas dans votre flotte' } }
      }
      truckId = existingTruck.id
    }

    const { data: existingTripTruck } = await (supabase.from('trip_trucks') as any)
      .select('id')
      .eq('trip_id', tripId)
      .eq('plate', plateUpper)
      .maybeSingle()

    if (existingTripTruck) {
      return { success: false, error: { _global: 'Ce camion est déjà associé à ce voyage' } }
    }

    // Insérer dans trip_trucks
    const { data: tripTruck, error } = await (supabase.from('trip_trucks') as any).insert({
      ...parsed.data,
      plate: plateUpper,
      trip_id: tripId,
      company_id: companyId,
      truck_id: truckId,
    }).select('id').single()

    if (error) return { success: false, error: { _global: error.message } }

    // Mettre à jour le registre global (vehicle_registry)
    const { data: existing } = await (supabase.from('vehicle_registry') as any)
      .select('id, trip_count')
      .eq('company_id', companyId)
      .eq('plate', plateUpper)
      .maybeSingle()

    if (existing) {
      await (supabase.from('vehicle_registry') as any)
        .update({
          last_seen_at: new Date().toISOString(),
          trip_count: (existing.trip_count || 0) + 1,
        })
        .eq('id', existing.id)
    } else {
      await (supabase.from('vehicle_registry') as any).insert({
        company_id: companyId,
        plate: plateUpper,
        truck_id: truckId,
        is_own_truck: parsed.data.is_own_truck,
        transport_company: parsed.data.transport_company || null,
        trip_count: 1,
      })
    }

    await logAudit({
      userId: user.id,
      companyId: companyId ?? '',
      action: 'ADD_TRIP_TRUCK',
      resource: 'trip_trucks',
      resourceId: tripTruck?.id,
    })

    revalidatePath(`/dashboard/voyages/${tripId}`)
    revalidatePath(`/api/data/voyages/${tripId}/trucks`)
    revalidatePath('/dashboard/camions/registre')
    revalidatePath('/api/data/camions/registre')
    return { success: true }
  } catch (err) {
    console.error('[addTripTruckAction]', err)
    return { success: false, error: { _global: 'Erreur inattendue' } }
  }
}

export async function removeTripTruckAction(truckEntryId: string, tripId: string) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, error: 'Non autorisé' }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) return { success: false, error: 'Compagnie introuvable' }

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

    const { data: tripTruck } = await (supabase.from('trip_trucks') as any)
      .select('plate')
      .eq('id', truckEntryId)
      .eq('trip_id', tripId)
      .eq('company_id', userData.company_id)
      .maybeSingle()

    if (!tripTruck) return { success: false, error: 'Camion introuvable' }

    const { error } = await (supabase.from('trip_trucks') as any)
      .delete()
      .eq('id', truckEntryId)
      .eq('company_id', userData?.company_id)

    if (error) return { success: false, error: error.message }

    const { count: remainingCount } = await (supabase.from('trip_trucks') as any)
      .select('id', { count: 'exact', head: true })
      .eq('company_id', userData.company_id)
      .eq('plate', tripTruck.plate)

    await (supabase.from('vehicle_registry') as any)
      .update({ trip_count: remainingCount || 0, last_seen_at: new Date().toISOString() })
      .eq('company_id', userData.company_id)
      .eq('plate', tripTruck.plate)

    revalidatePath(`/dashboard/voyages/${tripId}`)
    revalidatePath(`/api/data/voyages/${tripId}/trucks`)
    revalidatePath('/dashboard/camions/registre')
    revalidatePath('/api/data/camions/registre')
    return { success: true }
  } catch {
    return { success: false, error: 'Erreur inattendue' }
  }
}
