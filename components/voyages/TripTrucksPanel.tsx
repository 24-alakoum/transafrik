'use client'

import * as React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import {
  addTripTruckAction,
  removeTripTruckAction,
} from '@/app/dashboard/voyages/[id]/actions-trucks'
import {
  tripTruckSchema,
  type TripTruckInput,
} from '@/lib/validations/trip-truck'
import {
  Truck, Plus, Trash2, Building2, User, Package, CalendarDays, MapPin,
} from 'lucide-react'

// ── Types ────────────────────────────────────────────────────────────────────

interface TripTruckEntry {
  id: string
  plate: string
  is_own_truck: boolean
  truck_id?: string | null
  driver_name?: string | null
  driver_phone?: string | null
  transport_company?: string | null
  cargo_description?: string | null
  cargo_weight_kg?: number | null
  bl_references?: string | null
  client_name?: string | null
  loading_location?: string | null
  unloading_date?: string | null
  is_external_bl?: boolean
  created_at: string
}

interface TripTrucksPanelProps {
  tripId: string
  initialTrucks?: TripTruckEntry[]
  isClosed?: boolean
}

// ── Add Truck Form Modal ──────────────────────────────────────────────────────

function AddTruckModal({
  tripId,
  onClose,
  onSaved,
}: {
  tripId: string
  onClose: () => void
  onSaved: () => void
}) {
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const { register, handleSubmit, watch, formState: { errors } } = useForm<TripTruckInput>({
    resolver: zodResolver(tripTruckSchema) as any,
    defaultValues: {
      plate: '',
      is_own_truck: false,
      driver_name: '',
      driver_phone: '',
      transport_company: '',
      cargo_description: '',
      cargo_weight_kg: undefined,
      bl_references: '',
      client_name: '',
      loading_location: '',
      unloading_date: '',
      is_external_bl: false,
    },
  })

  const isOwn = watch('is_own_truck')

  const onSubmit = async (data: TripTruckInput) => {
    setIsSubmitting(true)
    try {
      const result = await addTripTruckAction(tripId, data)
      if (result.success) {
        toast.success('Camion ajouté au voyage')
        onSaved()
        onClose()
      } else {
        const errMsg = result.error && '_global' in result.error
          ? (result.error as any)._global
          : 'Erreur lors de l\'enregistrement'
        toast.error(errMsg)
      }
    } catch {
      toast.error('Erreur inattendue')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Ajouter un camion au voyage"
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="truck-form" isLoading={isSubmitting}>Ajouter</Button>
        </div>
      }
    >
      <form id="truck-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          {...register('plate')}
          label="Immatriculation *"
          placeholder="Ex: AB-1234-C"
          error={errors.plate?.message}
        />

        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" {...register('is_own_truck')} className="checkbox checkbox-sm" />
          <span className="text-sm text-text-secondary">Ce camion fait partie de notre flotte</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" {...register('is_external_bl')} className="checkbox checkbox-sm" />
          <span className="text-sm text-text-secondary">Ce camion transporte un BL tiers / externe</span>
        </label>

        {!isOwn && (
          <div className="p-3 bg-bg-surface rounded-xl border border-border-base space-y-3">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Informations du transporteur tiers</p>
            <Input
              {...register('transport_company')}
              label="Société de transport"
              placeholder="Ex: Trans Sahel SARL"
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                {...register('driver_name')}
                label="Nom du chauffeur"
                placeholder="Ex: Amadou"
              />
              <Input
                {...register('driver_phone')}
                label="Téléphone"
                placeholder="Ex: +223 70 00 00 00"
              />
            </div>
          </div>
        )}

        <Input
          {...register('cargo_description')}
          label="Marchandise transportée"
          placeholder="Ex: 2 conteneurs 40' de ciment"
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            {...register('cargo_weight_kg')}
            type="number"
            label="Poids (kg)"
            placeholder="Ex: 28000"
          />
          <Input
            {...register('bl_references')}
            label="Références BL"
            placeholder="Ex: BL-001, BL-002"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            {...register('client_name')}
            label="Client / propriétaire du BL"
            placeholder="Ex: Groupe Vespero SARL"
          />
          <Input
            {...register('loading_location')}
            label="Lieu de chargement"
            placeholder="Ex: Port de Dakar"
          />
        </div>

        <Input
          {...register('unloading_date')}
          type="date"
          label="Date de déchargement"
        />
      </form>
    </Modal>
  )
}

// ── Main Panel ────────────────────────────────────────────────────────────────

export function TripTrucksPanel({ tripId, initialTrucks = [], isClosed = false }: TripTrucksPanelProps) {
  const [trucks, setTrucks] = React.useState<TripTruckEntry[]>(initialTrucks)
  const [showForm, setShowForm] = React.useState(false)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [isRefreshing, setIsRefreshing] = React.useState(false)

  const ownTrucks = trucks.filter(t => t.is_own_truck)
  const thirdPartyTrucks = trucks.filter(t => !t.is_own_truck)

  const refreshTrucks = React.useCallback(async () => {
    setIsRefreshing(true)
    try {
      const res = await fetch(`/api/data/voyages/${tripId}/trucks`, { credentials: 'include' })
      if (res.ok) {
        const json = await res.json()
        setTrucks(json.data || [])
      }
    } finally {
      setIsRefreshing(false)
    }
  }, [tripId])

  const handleRemove = async (entryId: string) => {
    if (!confirm('Retirer ce camion du voyage ?')) return
    setDeletingId(entryId)
    const result = await removeTripTruckAction(entryId, tripId)
    setDeletingId(null)
    if (result.success) {
      toast.success('Camion retiré')
      await refreshTrucks()
    } else {
      toast.error('Erreur lors de la suppression')
    }
  }

  if (trucks.length === 0 && isClosed) return null

  return (
    <div className="bg-bg-card rounded-2xl border border-border-base shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between p-5 border-b border-border-base">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
            <Truck className="w-4 h-4 text-purple-400" />
          </div>
          <div>
            <h3 className="text-base font-syne font-semibold text-text-primary">
              Camions du voyage
            </h3>
            <p className="text-xs text-text-muted">
              {ownTrucks.length} propre{ownTrucks.length !== 1 ? 's' : ''} · {thirdPartyTrucks.length} tiers
              {isRefreshing && <span className="ml-2 text-accent">· Actualisation...</span>}
            </p>
          </div>
        </div>
        {!isClosed && (
          <Button size="sm" onClick={() => setShowForm(true)} className="text-xs">
            <Plus className="w-3.5 h-3.5 mr-1" /> Ajouter
          </Button>
        )}
      </div>

      {/* Truck list */}
      <div className="p-5">
        {trucks.length === 0 ? (
          <div className="text-center py-6 text-text-muted">
            <Truck className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">Aucun camion enregistré pour ce voyage.</p>
            <p className="text-xs mt-1">Les BL peuvent être transportés par vos camions ou des tiers.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {trucks.map(truck => (
              <div
                key={truck.id}
                className={`flex items-start justify-between p-3 rounded-xl border transition-colors ${
                  truck.is_own_truck
                    ? 'bg-accent/5 border-accent/20'
                    : 'bg-bg-surface border-border-base'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    truck.is_own_truck ? 'bg-accent/20 text-accent' : 'bg-bg-raised text-text-muted'
                  }`}>
                    <Truck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-text-primary">{truck.plate}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                        truck.is_own_truck
                          ? 'bg-accent/20 text-accent'
                          : 'bg-warning/20 text-warning'
                      }`}>
                        {truck.is_own_truck ? 'Notre flotte' : 'Sous-traitant'}
                      </span>
                      {truck.is_external_bl && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-purple-500/20 text-purple-400">
                          BL tiers
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-text-muted">
                      {truck.transport_company && (
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />{truck.transport_company}
                        </span>
                      )}
                      {truck.driver_name && (
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3" />{truck.driver_name}
                          {truck.driver_phone && ` (${truck.driver_phone})`}
                        </span>
                      )}
                      {truck.cargo_description && (
                        <span className="flex items-center gap-1">
                          <Package className="w-3 h-3" />{truck.cargo_description}
                        </span>
                      )}
                      {truck.client_name && (
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />Client : {truck.client_name}
                        </span>
                      )}
                      {truck.loading_location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />Chargement : {truck.loading_location}
                        </span>
                      )}
                      {truck.unloading_date && (
                        <span className="flex items-center gap-1">
                          <CalendarDays className="w-3 h-3" />Déchargement : {new Date(`${truck.unloading_date}T00:00:00`).toLocaleDateString('fr-FR')}
                        </span>
                      )}
                    </div>

                    {truck.bl_references && (
                      <p className="text-xs text-text-secondary mt-1">
                        <span className="font-medium">BL :</span> {truck.bl_references}
                      </p>
                    )}
                  </div>
                </div>

                {!isClosed && (
                  <button
                    onClick={() => handleRemove(truck.id)}
                    disabled={deletingId === truck.id}
                    className="p-1.5 rounded-lg hover:bg-danger/10 text-text-muted hover:text-danger transition-colors flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Form Modal */}
      {showForm && (
        <AddTruckModal
          tripId={tripId}
          onClose={() => setShowForm(false)}
          onSaved={refreshTrucks}
        />
      )}
    </div>
  )
}
