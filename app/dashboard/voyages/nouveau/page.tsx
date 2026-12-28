'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { voyageSchema, type VoyageInput } from '@/lib/validations/voyage'
import { createVoyageAction } from '../actions'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Save } from 'lucide-react'
import Link from 'next/link'
import { useClients, useCamions, useChauffeurs } from '@/lib/queries/hooks'

export default function NouveauVoyagePage() {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  
  // Fetching data via React Query hooks (which use the fixed API routes)
  const { data: clientsData } = useClients()
  const { data: trucksData } = useCamions({ status: 'available' })
  const { data: driversData } = useChauffeurs({ status: 'available' })

  const clients = clientsData?.data || []
  const trucks = trucksData?.data || []
  const drivers = driversData?.data || []

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    formState: { errors },
  } = useForm<VoyageInput>({
    resolver: zodResolver(voyageSchema) as any,
    defaultValues: {
      status: 'draft',
      revenue_fcfa: 0,
      cargo_weight_kg: 0,
      truck_source: 'own',
    }
  })

  const dep = watch('departure_date')
  const pArr = watch('port_arrival_date')
  const pDep = watch('port_departure_date')
  const arr = watch('arrival_date')
  const truckSource = watch('truck_source')

  React.useEffect(() => {
    if (dep && pArr) {
      const ms = new Date(pArr).getTime() - new Date(dep).getTime()
      setValue('aller_days', Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24))))
    }
  }, [dep, pArr, setValue])

  React.useEffect(() => {
    if (pDep && arr) {
      const ms = new Date(arr).getTime() - new Date(pDep).getTime()
      setValue('retour_days', Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24))))
    }
  }, [pDep, arr, setValue])

  const onSubmit = (data: VoyageInput) => {
    startTransition(async () => {
      // Nettoyage des chaînes vides pour les UUIDs
      const payload = { ...data }
      if (!payload.client_id) payload.client_id = null
      if (!payload.driver_id) payload.driver_id = null

      if (payload.truck_source === 'third_party') {
        payload.truck_id = null
        payload.driver_id = null
      } else if (!payload.truck_id) {
        payload.truck_id = null
      }

      const result = await createVoyageAction(payload)
      
      if (!result.success && result.error) {
        if ('_global' in result.error) {
          toast.error(result.error._global)
        } else {
          Object.entries(result.error).forEach(([field, messages]) => {
            setError(field as keyof VoyageInput, { type: 'server', message: messages?.[0] })
          })
        }
      } else if (result.success) {
        toast.success('Voyage créé avec succès')
        router.push(`/dashboard/voyages/${result.tripId}`)
      }
    })
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/voyages">
          <Button variant="ghost" size="icon" className="rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-syne font-bold text-text-primary">Nouveau Voyage</h1>
          <p className="text-text-secondary text-sm">Créez un nouveau dossier d'expédition</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        {/* Section Trajet */}
        <div className="bg-bg-card rounded-2xl p-6 border border-border-base shadow-sm space-y-4">
          <h2 className="text-lg font-syne font-semibold text-text-primary mb-4">Informations du trajet</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              {...register('origin')}
              label="Lieu de départ *"
              placeholder="Ex: Bamako, Mali"
              error={errors.origin?.message}
            />
            <Input
              {...register('destination')}
              label="Lieu d'arrivée *"
              placeholder="Ex: Dakar, Sénégal"
              error={errors.destination?.message}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              {...register('departure_date')}
              type="date"
              label="Départ Bamako"
              error={errors.departure_date?.message}
            />
            <Input
              {...register('port_arrival_date')}
              type="date"
              label="Arrivée au port"
              error={errors.port_arrival_date?.message}
            />
            <Input
              {...register('port_departure_date')}
              type="date"
              label="Sortie du port"
              error={errors.port_departure_date?.message}
            />
            <Input
              {...register('arrival_date')}
              type="date"
              label="Retour Bamako"
              error={errors.arrival_date?.message}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              {...register('aller_days')}
              type="number"
              label="Jours (Aller)"
              placeholder="Auto calculé"
              error={errors.aller_days?.message}
            />
            <Input
              {...register('retour_days')}
              type="number"
              label="Jours (Retour)"
              placeholder="Auto calculé"
              error={errors.retour_days?.message}
            />
            <div className="form-control w-full">
              <label className="label pt-0"><span className="label-text text-text-secondary font-medium">Statut du voyage</span></label>
              <select {...register('status')} className="select select-bordered bg-bg-surface border-border-base w-full">
                <option value="draft">Brouillon</option>
                <option value="loading">En chargement</option>
                <option value="in_transit">En transit</option>
                <option value="delivered">Livré</option>
                <option value="cancelled">Annulé</option>
              </select>
              {errors.status && <span className="text-danger text-xs mt-1">{errors.status.message}</span>}
            </div>
          </div>
        </div>

        {/* Section Affection */}
        <div className="bg-bg-card rounded-2xl p-6 border border-border-base shadow-sm space-y-4">
          <h2 className="text-lg font-syne font-semibold text-text-primary mb-4">Affectations</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="form-control w-full">
              <label className="label pt-0"><span className="label-text text-text-secondary font-medium">Client</span></label>
              <select {...register('client_id')} className="select select-bordered bg-bg-surface border-border-base w-full">
                <option value="">Sélectionner un client</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {errors.client_id && <span className="text-danger text-xs mt-1">{errors.client_id.message}</span>}
            </div>

            <div className="form-control w-full">
              <label className="label pt-0"><span className="label-text text-text-secondary font-medium">Type de camion *</span></label>
              <select {...register('truck_source')} className="select select-bordered bg-bg-surface border-border-base w-full">
                <option value="own">Notre camion</option>
                <option value="third_party">Camion tiers / sous-traitant</option>
              </select>
            </div>

            {truckSource === 'own' ? (
              <>
                <div className="form-control w-full">
                  <label className="label pt-0"><span className="label-text text-text-secondary font-medium">Camion *</span></label>
                  <select {...register('truck_id')} className="select select-bordered bg-bg-surface border-border-base w-full">
                    <option value="">Sélectionner un camion</option>
                    {trucks.map(t => <option key={t.id} value={t.id}>{t.plate}</option>)}
                  </select>
                  {errors.truck_id && <span className="text-danger text-xs mt-1">{errors.truck_id.message}</span>}
                </div>

                <div className="form-control w-full">
                  <label className="label pt-0"><span className="label-text text-text-secondary font-medium">Chauffeur</span></label>
                  <select {...register('driver_id')} className="select select-bordered bg-bg-surface border-border-base w-full">
                    <option value="">Sélectionner un chauffeur</option>
                    {drivers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                  </select>
                  {errors.driver_id && <span className="text-danger text-xs mt-1">{errors.driver_id.message}</span>}
                </div>
              </>
            ) : (
              <>
                <Input
                  {...register('third_party_plate')}
                  label="Immatriculation du camion tiers *"
                  placeholder="Ex: AB-1234-C"
                  error={errors.third_party_plate?.message}
                />
                <Input
                  {...register('transport_company')}
                  label="Société de transport"
                  placeholder="Ex: Trans Sahel SARL"
                  error={errors.transport_company?.message}
                />
                <Input
                  {...register('third_party_driver_name')}
                  label="Nom du chauffeur tiers"
                  placeholder="Ex: Amadou"
                  error={errors.third_party_driver_name?.message}
                />
                <Input
                  {...register('third_party_driver_phone')}
                  label="Téléphone du chauffeur tiers"
                  placeholder="Ex: +223 70 00 00 00"
                  error={errors.third_party_driver_phone?.message}
                />
              </>
            )}
          </div>
        </div>

        {/* Section Marchandise & Finance */}
        <div className="bg-bg-card rounded-2xl p-6 border border-border-base shadow-sm space-y-4">
          <h2 className="text-lg font-syne font-semibold text-text-primary mb-4">Marchandise & Finances</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              {...register('cargo_type')}
              label="Type de marchandise"
              placeholder="Ex: Ciment"
              error={errors.cargo_type?.message}
            />
            <Input
              {...register('cargo_weight_kg')}
              type="number"
              label="Poids (kg)"
              error={errors.cargo_weight_kg?.message}
            />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Input
                {...register('revenue_fcfa')}
                type="number"
                label="Prix de prestation convenu (FCFA)"
                placeholder="Ex: 2500000"
                error={errors.revenue_fcfa?.message}
              />
              <p className="text-xs text-text-muted mt-1">Prix convenu avec le client. Les dépenses réelles (carburant, péage, etc.) se saisissent dans la section Dépenses.</p>
            </div>
          </div>
          
          <div className="form-control w-full">
            <label className="label pt-0"><span className="label-text text-text-secondary font-medium">Notes & Instructions</span></label>
            <textarea 
              {...register('notes')} 
              className="textarea textarea-bordered bg-bg-surface border-border-base h-24" 
              placeholder="Instructions pour le chauffeur..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Link href="/dashboard/voyages">
            <Button variant="ghost" type="button">Annuler</Button>
          </Link>
          <Button type="submit" isLoading={isPending}>
            <Save className="w-4 h-4 mr-2" />
            Créer le voyage
          </Button>
        </div>
      </form>
    </div>
  )
}
