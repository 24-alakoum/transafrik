'use server'

import { createClient } from '@/lib/supabase/server'
import { voyageSchema } from '@/lib/validations/voyage'
import { logAudit } from '@/lib/audit'
import { generateReference } from '@/lib/utils'

async function syncDriverAndTruckStatus(
  supabase: any,
  companyId: string,
  driverId: string | null | undefined,
  truckId: string | null | undefined,
  tripStatus: string,
  oldDriverId?: string | null,
  oldTruckId?: string | null
) {
  try {
    const isFinished = ['delivered', 'cancelled'].includes(tripStatus)

    if (driverId) {
      const driverStatus = isFinished ? 'available' : 'on_trip'
      await supabase.from('drivers').update({ status: driverStatus }).eq('id', driverId).eq('company_id', companyId)
    }

    if (oldDriverId && oldDriverId !== driverId) {
      await supabase.from('drivers').update({ status: 'available' }).eq('id', oldDriverId).eq('company_id', companyId)
    }

    if (truckId) {
      const truckStatus = isFinished ? 'available' : (tripStatus === 'loading' ? 'loading' : 'in_transit')
      await supabase.from('trucks').update({ status: truckStatus }).eq('id', truckId).eq('company_id', companyId)
    }

    if (oldTruckId && oldTruckId !== truckId) {
      await supabase.from('trucks').update({ status: 'available' }).eq('id', oldTruckId).eq('company_id', companyId)
    }
  } catch (e) {
    console.error('[syncDriverAndTruckStatus Error]', e)
  }
}

export async function createVoyageAction(formData: unknown) {
  try {
    const parsed = voyageSchema.safeParse(formData)
    if (!parsed.success) {
      return { success: false, error: parsed.error.flatten().fieldErrors }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: { _global: 'Non autorisé' } }
    }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) {
      return { success: false, error: { _global: 'Compagnie introuvable' } }
    }

    // Generate unique reference (e.g. TRP-20260515-XXXX)
    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '')
    const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase()
    const reference = `TRP-${dateStr}-${randomStr}`

    const {
      truck_source,
      third_party_plate,
      transport_company,
      third_party_driver_name,
      third_party_driver_phone,
      ...tripData
    } = parsed.data
    const truckSource = truck_source || 'own'

    const { data: trip, error } = (await supabase
      .from('trips')
      .insert({
        ...tripData,
        reference,
        company_id: userData.company_id,
        created_by: user.id,
      } as any)
      .select('id')
      .single()) as any

    if (error) {
      return { success: false, error: { _global: error.message } }
    }

    let tripTruckPlate: string | null = null
    let tripTruckId: string | null = null

    if (truckSource === 'own' && tripData.truck_id) {
      const { data: truck } = await supabase
        .from('trucks')
        .select('id, plate')
        .eq('id', tripData.truck_id)
        .eq('company_id', userData.company_id)
        .maybeSingle() as any

      if (!truck) {
        await supabase.from('trips').delete().eq('id', trip.id)
        return { success: false, error: { _global: 'Camion introuvable dans votre flotte' } }
      }

      tripTruckPlate = truck.plate.trim().toUpperCase()
      tripTruckId = truck.id
    } else if (truckSource === 'third_party') {
      tripTruckPlate = third_party_plate?.trim().toUpperCase() || null
    }

    if (tripTruckPlate) {
      const { error: tripTruckError } = await (supabase.from('trip_trucks') as any).insert({
        company_id: userData.company_id,
        trip_id: trip.id,
        truck_id: tripTruckId,
        plate: tripTruckPlate,
        is_own_truck: truckSource === 'own',
        driver_name: truckSource === 'own'
          ? null
          : third_party_driver_name?.trim() || null,
        driver_phone: truckSource === 'own'
          ? null
          : third_party_driver_phone?.trim() || null,
        transport_company: truckSource === 'own'
          ? null
          : transport_company?.trim() || null,
        cargo_description: tripData.cargo_desc?.trim() || tripData.cargo_type?.trim() || null,
        cargo_weight_kg: tripData.cargo_weight_kg ?? null,
      })

      if (tripTruckError) {
        await supabase.from('trips').delete().eq('id', trip.id)
        return { success: false, error: { _global: tripTruckError.message } }
      }

      const { data: registryEntry } = await (supabase.from('vehicle_registry') as any)
        .select('id, trip_count')
        .eq('company_id', userData.company_id)
        .eq('plate', tripTruckPlate)
        .maybeSingle()

      if (registryEntry) {
        await (supabase.from('vehicle_registry') as any)
          .update({
            last_seen_at: new Date().toISOString(),
            trip_count: (registryEntry.trip_count || 0) + 1,
          })
          .eq('id', registryEntry.id)
      } else {
        await (supabase.from('vehicle_registry') as any).insert({
          company_id: userData.company_id,
          plate: tripTruckPlate,
          truck_id: tripTruckId,
          is_own_truck: truckSource === 'own',
          transport_company: truckSource === 'third_party'
            ? transport_company?.trim() || null
            : null,
          trip_count: 1,
        })
      }
    }

    // Synchroniser automatiquement le statut du chauffeur et du camion
    await syncDriverAndTruckStatus(
      supabase,
      userData.company_id,
      parsed.data.driver_id,
      parsed.data.truck_id,
      parsed.data.status || 'draft'
    )

    // Synchronisation automatique dans la table `revenues` si un revenu est spécifié
    if (parsed.data.revenue_fcfa && Number(parsed.data.revenue_fcfa) > 0) {
      try {
        await supabase.from('revenues').insert({
          company_id: userData.company_id,
          trip_id: trip.id,
          client_id: parsed.data.client_id || null,
          description: `Recette voyage ${reference} (${parsed.data.origin} -> ${parsed.data.destination})`,
          amount_fcfa: Number(parsed.data.revenue_fcfa),
          date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
          source: 'transport',
          status: 'encaisse',
          reference: reference,
        })
      } catch (revErr) {
        console.error('[createVoyageAction Sync Revenue Error]', revErr)
      }
    }

    // Synchronisation automatique dans la table `expenses` si frais_aller_fcfa ou frais_retour_fcfa spécifiés
    if (parsed.data.frais_aller_fcfa && Number(parsed.data.frais_aller_fcfa) > 0) {
      try {
        await supabase.from('expenses').insert({
          company_id: userData.company_id,
          trip_id: trip.id,
          truck_id: parsed.data.truck_id || null,
          category: 'frais_aller',
          description: `Frais aller voyage ${reference} (${parsed.data.origin} -> ${parsed.data.destination})`,
          amount_fcfa: Number(parsed.data.frais_aller_fcfa),
          date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
          created_by: user.id,
        })
      } catch (expErr) {
        console.error('[createVoyageAction Sync Frais Aller Error]', expErr)
      }
    }

    if (parsed.data.frais_retour_fcfa && Number(parsed.data.frais_retour_fcfa) > 0) {
      try {
        await supabase.from('expenses').insert({
          company_id: userData.company_id,
          trip_id: trip.id,
          truck_id: parsed.data.truck_id || null,
          category: 'frais_retour',
          description: `Frais retour voyage ${reference} (${parsed.data.origin} -> ${parsed.data.destination})`,
          amount_fcfa: Number(parsed.data.frais_retour_fcfa),
          date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
          created_by: user.id,
        })
      } catch (expErr) {
        console.error('[createVoyageAction Sync Frais Retour Error]', expErr)
      }
    }

    await logAudit({
      userId: user.id,
      companyId: userData.company_id,
      action: 'CREATE_TRIP',
      resource: 'trips',
      resourceId: trip?.id,
    })

    // Notification automatique
    try {
      await supabase.from('notifications').insert({
        company_id: userData.company_id,
        type: 'trip',
        title: `🚚 Nouveau Voyage — ${reference}`,
        body: `Voyage ${reference} créé : ${parsed.data.origin} ➔ ${parsed.data.destination}.`,
        read_at: null,
      })
    } catch (_) {}

    return { success: true, tripId: trip?.id }
  } catch (err) {
    console.error('[createVoyageAction]', err)
    return { success: false, error: { _global: 'Une erreur inattendue est survenue' } }
  }
}

export async function updateVoyageAction(id: string, formData: unknown) {
  try {
    const parsed = voyageSchema.safeParse(formData)
    if (!parsed.success) {
      return { success: false, error: parsed.error.flatten().fieldErrors }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: { _global: 'Non autorisé' } }
    }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    if (!userData?.company_id) {
      return { success: false, error: { _global: 'Compagnie introuvable' } }
    }

    // Récupérer l'ancien voyage pour ajuster si le chauffeur/camion a changé
    const { data: oldTrip } = await supabase
      .from('trips')
      .select('driver_id, truck_id, status')
      .eq('id', id)
      .single()

    const {
      truck_source: _truckSource,
      third_party_plate: _thirdPartyPlate,
      transport_company: _transportCompany,
      third_party_driver_name: _thirdPartyDriverName,
      third_party_driver_phone: _thirdPartyDriverPhone,
      ...tripData
    } = parsed.data

    const { error } = await (supabase
      .from('trips') as any)
      .update({
        ...tripData,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('company_id', userData.company_id)

    if (error) {
      return { success: false, error: { _global: error.message } }
    }

    // Synchroniser automatiquement les statuts chauffeur & camion
    await syncDriverAndTruckStatus(
      supabase,
      userData.company_id,
      parsed.data.driver_id,
      parsed.data.truck_id,
      parsed.data.status || oldTrip?.status || 'draft',
      oldTrip?.driver_id,
      oldTrip?.truck_id
    )

    // Mettre à jour ou ajouter la recette associée
    if (parsed.data.revenue_fcfa !== undefined) {
      try {
        const revAmount = Number(parsed.data.revenue_fcfa || 0)
        const { data: existingRev } = await supabase
          .from('revenues')
          .select('id')
          .eq('trip_id', id)
          .maybeSingle()

        if (existingRev) {
          if (revAmount > 0) {
            await supabase
              .from('revenues')
              .update({
                amount_fcfa: revAmount,
                client_id: parsed.data.client_id || null,
                date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
                description: `Recette voyage (${parsed.data.origin} -> ${parsed.data.destination})`,
                updated_at: new Date().toISOString(),
              })
              .eq('id', existingRev.id)
          } else {
            await supabase.from('revenues').delete().eq('id', existingRev.id)
          }
        } else if (revAmount > 0) {
          const { data: currentTrip } = await supabase.from('trips').select('reference').eq('id', id).single()
          await supabase.from('revenues').insert({
            company_id: userData.company_id,
            trip_id: id,
            client_id: parsed.data.client_id || null,
            description: `Recette voyage ${currentTrip?.reference || ''} (${parsed.data.origin} -> ${parsed.data.destination})`,
            amount_fcfa: revAmount,
            date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
            source: 'transport',
            status: 'encaisse',
            reference: currentTrip?.reference || null,
          })
        }
      } catch (revErr) {
        console.error('[updateVoyageAction Sync Revenue Error]', revErr)
      }
    }

    // Mettre à jour ou ajouter les dépenses frais_aller et frais_retour associées
    if (parsed.data.frais_aller_fcfa !== undefined) {
      try {
        const amount = Number(parsed.data.frais_aller_fcfa || 0)
        const { data: existingExp } = await supabase
          .from('expenses')
          .select('id')
          .eq('trip_id', id)
          .eq('category', 'frais_aller')
          .maybeSingle()

        if (existingExp) {
          if (amount > 0) {
            await supabase
              .from('expenses')
              .update({
                amount_fcfa: amount,
                truck_id: parsed.data.truck_id || null,
                date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
                description: `Frais aller voyage (${parsed.data.origin} -> ${parsed.data.destination})`,
              })
              .eq('id', existingExp.id)
          } else {
            await supabase.from('expenses').delete().eq('id', existingExp.id)
          }
        } else if (amount > 0) {
          await supabase.from('expenses').insert({
            company_id: userData.company_id,
            trip_id: id,
            truck_id: parsed.data.truck_id || null,
            category: 'frais_aller',
            description: `Frais aller voyage (${parsed.data.origin} -> ${parsed.data.destination})`,
            amount_fcfa: amount,
            date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
            created_by: user.id,
          })
        }
      } catch (expErr) {
        console.error('[updateVoyageAction Sync Frais Aller Error]', expErr)
      }
    }

    if (parsed.data.frais_retour_fcfa !== undefined) {
      try {
        const amount = Number(parsed.data.frais_retour_fcfa || 0)
        const { data: existingExp } = await supabase
          .from('expenses')
          .select('id')
          .eq('trip_id', id)
          .eq('category', 'frais_retour')
          .maybeSingle()

        if (existingExp) {
          if (amount > 0) {
            await supabase
              .from('expenses')
              .update({
                amount_fcfa: amount,
                truck_id: parsed.data.truck_id || null,
                date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
                description: `Frais retour voyage (${parsed.data.origin} -> ${parsed.data.destination})`,
              })
              .eq('id', existingExp.id)
          } else {
            await supabase.from('expenses').delete().eq('id', existingExp.id)
          }
        } else if (amount > 0) {
          await supabase.from('expenses').insert({
            company_id: userData.company_id,
            trip_id: id,
            truck_id: parsed.data.truck_id || null,
            category: 'frais_retour',
            description: `Frais retour voyage (${parsed.data.origin} -> ${parsed.data.destination})`,
            amount_fcfa: amount,
            date: parsed.data.departure_date || new Date().toISOString().split('T')[0],
            created_by: user.id,
          })
        }
      } catch (expErr) {
        console.error('[updateVoyageAction Sync Frais Retour Error]', expErr)
      }
    }


    await logAudit({
      userId: user.id,
      companyId: userData.company_id,
      action: 'UPDATE_TRIP',
      resource: 'trips',
      resourceId: id,
    })

    return { success: true, tripId: id }
  } catch (err) {
    console.error('[updateVoyageAction]', err)
    return { success: false, error: { _global: 'Une erreur inattendue est survenue' } }
  }
}

export async function updateVoyageStatusAction(id: string, status: string) {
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

    const { data: currentTrip } = await supabase
      .from('trips')
      .select('driver_id, truck_id')
      .eq('id', id)
      .single()

    const { error } = await (supabase
      .from('trips') as any)
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', userData.company_id)

    if (error) return { success: false, error: error.message }

    if (currentTrip) {
      await syncDriverAndTruckStatus(
        supabase,
        userData.company_id,
        currentTrip.driver_id,
        currentTrip.truck_id,
        status
      )
    }

    await logAudit({
      userId: user.id,
      companyId: userData.company_id,
      action: 'UPDATE_TRIP_STATUS',
      resource: 'trips',
      resourceId: id,
    })

    // Notification automatique de changement de statut
    const statusLabels: Record<string, string> = {
      draft: 'Brouillon', planned: 'Planifié', loading: 'Chargement',
      in_transit: 'En transit', delivered: 'Livré', cancelled: 'Annulé',
    }
    try {
      await supabase.from('notifications').insert({
        company_id: userData.company_id,
        type: status === 'delivered' ? 'delivery' : 'trip',
        title: `🔄 Voyage mis à jour — ${statusLabels[status] || status}`,
        body: `Le voyage a été mis à jour au statut "${statusLabels[status] || status}".`,
        read_at: null,
      })
    } catch (_) {}

    return { success: true }
  } catch (err) {
    console.error('[updateVoyageStatusAction]', err)
    return { success: false, error: 'Erreur inattendue' }
  }
}

export async function deleteVoyageAction(id: string) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { success: false, error: 'Non autorisé' }

    const { data: userData } = (await supabase.from('users').select('company_id').eq('id', user.id).single()) as any

    const { data: currentTrip } = await supabase
      .from('trips')
      .select('driver_id, truck_id')
      .eq('id', id)
      .single()

    const { error } = (await supabase
      .from('trips')
      .delete()
      .eq('id', id)
      .eq('company_id', userData?.company_id)) as any

    if (error) return { success: false, error: error.message }

    if (currentTrip) {
      await syncDriverAndTruckStatus(
        supabase,
        userData?.company_id,
        null,
        null,
        'delivered',
        currentTrip.driver_id,
        currentTrip.truck_id
      )
    }

    // Nettoyer la recette et les dépenses liées
    try {
      await supabase.from('revenues').delete().eq('trip_id', id)
      await supabase.from('expenses').delete().eq('trip_id', id)
    } catch {}

    await logAudit({
      userId: user.id,
      companyId: userData?.company_id ?? '',
      action: 'DELETE_TRIP',
      resource: 'trips',
      resourceId: id,
    })

    return { success: true }
  } catch (err) {
    console.error(err)
    return { success: false, error: 'Erreur inattendue' }
  }
}

