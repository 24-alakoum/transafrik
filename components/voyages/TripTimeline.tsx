'use client'

import * as React from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { formatFCFA, formatDate, formatTime } from '@/lib/utils'
import {
  createTripEventAction,
  updateTripEventAction,
  deleteTripEventAction,
} from '@/app/dashboard/voyages/[id]/actions-events'
import {
  tripEventSchema,
  EVENT_TYPE_LABELS,
  type TripEventInput,
} from '@/lib/validations/trip-event'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  MapPin, Ship, Package, AlertTriangle, FileText, Clock, Timer,
  CheckCircle2, Truck, Anchor, Plus, Edit2, Trash2,
  BadgeAlert, ChevronDown, ChevronUp,
} from 'lucide-react'

// ── Types ────────────────────────────────────────────────────────────────────

interface TripEvent {
  id: string
  event_type: TripEventInput['event_type']
  trip_truck_id?: string | null
  driver_name?: string | null
  location?: string | null
  event_date: string
  event_time?: string | null
  description?: string | null
  amount_fcfa?: number | null
  days_count?: number | null
  is_billable?: boolean
  created_at: string
}

interface TripTimelineProps {
  tripId: string
  initialEvents?: TripEvent[]
  tripTrucks?: Array<{ id: string; plate: string; is_own_truck: boolean }>
  availableDrivers?: string[]
  primaryDriverName?: string | null
  isClosed?: boolean
}

// ── Icon & Color helpers ──────────────────────────────────────────────────────

const EVENT_ICONS: Record<string, React.ReactNode> = {
  departure: <Truck className="w-4 h-4" />,
  checkpoint: <MapPin className="w-4 h-4" />,
  port_arrival: <Anchor className="w-4 h-4" />,
  customs_start: <Package className="w-4 h-4" />,
  customs_end: <CheckCircle2 className="w-4 h-4" />,
  port_departure: <Ship className="w-4 h-4" />,
  incident: <AlertTriangle className="w-4 h-4" />,
  detention_start: <Timer className="w-4 h-4" />,
  detention_end: <Timer className="w-4 h-4" />,
  demurrage_start: <BadgeAlert className="w-4 h-4" />,
  demurrage_end: <BadgeAlert className="w-4 h-4" />,
  delivery: <CheckCircle2 className="w-4 h-4" />,
  return: <Truck className="w-4 h-4" />,
  note: <FileText className="w-4 h-4" />,
}

const EVENT_COLORS: Record<string, string> = {
  departure: 'bg-accent/20 text-accent border-accent/30',
  checkpoint: 'bg-bg-raised text-text-secondary border-border-base',
  port_arrival: 'bg-warning/20 text-warning border-warning/30',
  customs_start: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  customs_end: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  port_departure: 'bg-accent/20 text-accent border-accent/30',
  incident: 'bg-danger/20 text-danger border-danger/30',
  detention_start: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  detention_end: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  demurrage_start: 'bg-red-600/20 text-red-400 border-red-600/30',
  demurrage_end: 'bg-red-600/20 text-red-400 border-red-600/30',
  delivery: 'bg-success/20 text-success border-success/30',
  return: 'bg-success/20 text-success border-success/30',
  note: 'bg-bg-raised text-text-muted border-border-base',
}

const DETENTION_TYPES = ['detention_start', 'detention_end', 'demurrage_start', 'demurrage_end']

function buildDriverGroups(
  events: TripEvent[],
  availableDrivers: string[],
  primaryDriverName?: string | null
) {
  const driverNames = Array.from(new Set([
    primaryDriverName,
    ...availableDrivers,
  ].filter((name): name is string => Boolean(name?.trim()))))

  const groups = new Map<string, TripEvent[]>()
  driverNames.forEach((name) => groups.set(name, []))

  events.forEach((event) => {
    const driverName = event.driver_name?.trim() || primaryDriverName || 'Chauffeur non affecté'
    if (!groups.has(driverName)) groups.set(driverName, [])
    groups.get(driverName)?.push(event)
  })

  return Array.from(groups.entries()).map(([driverName, driverEvents]) => ({
    driverName,
    events: driverEvents,
  }))
}

// ── Event Form Modal ──────────────────────────────────────────────────────────

function EventFormModal({
  tripId,
  event,
  tripTrucks,
  availableDrivers,
  primaryDriverName,
  onClose,
  onSaved,
}: {
  tripId: string
  event?: TripEvent | null
  tripTrucks: Array<{ id: string; plate: string; is_own_truck: boolean }>
  availableDrivers: string[]
  primaryDriverName?: string | null
  onClose: () => void
  onSaved: () => void
}) {
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const isEditing = !!event

  const { register, handleSubmit, watch, formState: { errors } } = useForm<TripEventInput>({
    resolver: zodResolver(tripEventSchema) as any,
    defaultValues: {
      event_type: event?.event_type || 'checkpoint',
      trip_truck_id: event?.trip_truck_id || '',
      driver_name: event?.driver_name || primaryDriverName || availableDrivers[0] || '',
      location: event?.location || '',
      event_date: event?.event_date || new Date().toISOString().split('T')[0],
      event_time: event?.event_time || '',
      description: event?.description || '',
      amount_fcfa: event?.amount_fcfa ?? undefined,
      days_count: event?.days_count ?? undefined,
      is_billable: event?.is_billable || false,
    },
  })

  const eventType = watch('event_type')
  const isDetention = DETENTION_TYPES.includes(eventType)

  const onSubmit = async (data: TripEventInput) => {
    setIsSubmitting(true)
    try {
      const result = isEditing
        ? await updateTripEventAction(event!.id, tripId, data)
        : await createTripEventAction(tripId, data)

      if (result.success) {
        toast.success(isEditing ? 'Événement mis à jour' : 'Événement ajouté à la timeline')
        onSaved()
        onClose()
      } else {
        const errMsg = result.error && '_global' in result.error
          ? String(result.error._global)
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
      title={isEditing ? 'Modifier l\'événement' : 'Ajouter un événement'}
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="event-form" isLoading={isSubmitting}>
            {isEditing ? 'Mettre à jour' : 'Ajouter'}
          </Button>
        </div>
      }
    >
      <form id="event-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="form-control w-full">
          <label className="label pt-0">
            <span className="label-text text-text-secondary font-medium">Type d&apos;événement *</span>
          </label>
          <select {...register('event_type')} className="select select-bordered bg-bg-surface border-border-base w-full">
            {Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        {tripTrucks.length > 0 && (
          <div className="form-control w-full">
            <label className="label pt-0">
              <span className="label-text text-text-secondary font-medium">Camion concerné</span>
            </label>
            <select
              {...register('trip_truck_id')}
              className="select select-bordered bg-bg-surface border-border-base w-full"
            >
              <option value="">Tous les camions / non associé</option>
              {tripTrucks.map((truck) => (
                <option key={truck.id} value={truck.id}>
                  {truck.plate} · {truck.is_own_truck ? 'Notre flotte' : 'Sous-traitant'}
                </option>
              ))}
            </select>
          </div>
        )}

        <Input
          {...register('driver_name')}
          label="Chauffeur *"
          placeholder="Nom du chauffeur"
          list="trip-driver-suggestions"
          error={errors.driver_name?.message}
        />
        <datalist id="trip-driver-suggestions">
          {availableDrivers.map((driverName) => (
            <option key={driverName} value={driverName} />
          ))}
        </datalist>

        <div className="grid grid-cols-2 gap-3">
          <Input
            {...register('event_date')}
            type="date"
            label="Date *"
            error={errors.event_date?.message}
          />
          <Input
            {...register('event_time')}
            type="time"
            label="Heure (optionnel)"
          />
        </div>

        <Input
          {...register('location')}
          label="Localisation"
          placeholder="Ex: Port de Dakar, Douane de Diboli..."
        />

        {isDetention && (
          <div className="grid grid-cols-2 gap-3 p-3 bg-orange-500/10 rounded-xl border border-orange-500/20">
            <Input
              {...register('days_count')}
              type="number"
              label="Nombre de jours"
              placeholder="0"
            />
            <Input
              {...register('amount_fcfa')}
              type="number"
              label="Montant (FCFA)"
              placeholder="0"
            />
          </div>
        )}

        <div className="form-control w-full">
          <label className="label pt-0">
            <span className="label-text text-text-secondary font-medium">Description / Notes</span>
          </label>
          <textarea
            {...register('description')}
            className="textarea textarea-bordered bg-bg-surface border-border-base h-20"
            placeholder="Détails de l'événement..."
          />
        </div>

        {isDetention && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" {...register('is_billable')} className="checkbox checkbox-sm" />
            <span className="text-sm text-text-secondary">Facturable au client</span>
          </label>
        )}
      </form>
    </Modal>
  )
}

// ── Main Timeline Component ───────────────────────────────────────────────────

export function TripTimeline({
  tripId,
  initialEvents = [],
  tripTrucks = [],
  availableDrivers = [],
  primaryDriverName,
  isClosed = false,
}: TripTimelineProps) {
  const [events, setEvents] = React.useState<TripEvent[]>(initialEvents)
  const [showForm, setShowForm] = React.useState(false)
  const [editingEvent, setEditingEvent] = React.useState<TripEvent | null>(null)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [isCollapsed, setIsCollapsed] = React.useState(false)
  const [isRefreshing, setIsRefreshing] = React.useState(false)

  const refreshEvents = React.useCallback(async () => {
    setIsRefreshing(true)
    try {
      const res = await fetch(`/api/data/voyages/${tripId}/events`, { credentials: 'include' })
      if (res.ok) {
        const json = await res.json()
        setEvents(json.data || [])
      }
    } finally {
      setIsRefreshing(false)
    }
  }, [tripId])

  const driverGroups = buildDriverGroups(events, availableDrivers, primaryDriverName)

  const handleDelete = async (eventId: string) => {
    if (!confirm('Supprimer cet événement ?')) return
    setDeletingId(eventId)
    const result = await deleteTripEventAction(eventId, tripId)
    setDeletingId(null)
    if (result.success) {
      toast.success('Événement supprimé')
      await refreshEvents()
    } else {
      toast.error('Erreur lors de la suppression')
    }
  }

  return (
    <div className="bg-bg-card rounded-2xl border border-border-base shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between p-5 border-b border-border-base">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
            <Ship className="w-4 h-4 text-accent" />
          </div>
          <div>
            <h3 className="text-base font-syne font-semibold text-text-primary">
              Timeline du Voyage
            </h3>
            <p className="text-xs text-text-muted">
              {events.length} événement{events.length !== 1 ? 's' : ''} enregistré{events.length !== 1 ? 's' : ''}
              {isRefreshing && <span className="ml-2 text-accent">· Actualisation...</span>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isClosed && (
            <Button
              size="sm"
              onClick={() => { setEditingEvent(null); setShowForm(true) }}
              className="text-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Ajouter
            </Button>
          )}
          <button
            onClick={() => setIsCollapsed(c => !c)}
            className="p-1.5 rounded-lg hover:bg-bg-raised text-text-muted transition-colors"
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Timeline body */}
      {!isCollapsed && (
        <div className="p-5">
          {driverGroups.length === 0 ? (
            <div className="text-center py-8 text-text-muted">
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">Aucun événement enregistré.</p>
              {!isClosed && (
                <p className="text-xs mt-1">Ajoutez les étapes du voyage pour le suivi en temps réel.</p>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {driverGroups.map(({ driverName, events: driverEvents }) => (
                <div key={driverName} className="border border-border-base rounded-xl p-4 bg-bg-surface/40">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-9 h-9 rounded-full bg-accent/15 text-accent flex items-center justify-center">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary">{driverName}</p>
                      <p className="text-xs text-text-muted">
                        {driverEvents.length} étape{driverEvents.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>

                  {driverEvents.length === 0 ? (
                    <p className="text-xs text-text-muted pl-12">Aucune étape enregistrée pour ce chauffeur.</p>
                  ) : (
                    <div className="relative">
                      <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-border-base" />
                      <div className="space-y-4">
                        {driverEvents.map((event) => {
                  const color = EVENT_COLORS[event.event_type] || EVENT_COLORS.note
                  const icon = EVENT_ICONS[event.event_type] || <FileText className="w-4 h-4" />
                  const label = EVENT_TYPE_LABELS[event.event_type] || event.event_type
                  const isDetentionType = DETENTION_TYPES.includes(event.event_type)

                  return (
                    <div key={event.id} className="flex gap-4 group relative">
                      {/* Icon dot */}
                      <div className={`relative z-10 w-8 h-8 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${color}`}>
                        {icon}
                      </div>

                      {/* Content */}
                      <div className="flex-1 pb-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-text-primary">{label}</span>
                              {event.trip_truck_id && (
                                <span className="text-[10px] px-1.5 py-0.5 bg-accent/10 text-accent rounded font-medium">
                                  {tripTrucks.find((truck) => truck.id === event.trip_truck_id)?.plate || 'Camion'}
                                </span>
                              )}
                              {isDetentionType && event.is_billable && (
                                <span className="text-[10px] px-1.5 py-0.5 bg-orange-500/20 text-orange-400 rounded font-medium">Facturable</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                              <span>{formatDate(event.event_date)}</span>
                              {event.event_time && <span>à {formatTime(event.event_time)}</span>}
                              {event.location && (
                                <>
                                  <span>·</span>
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3" />{event.location}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          {!isClosed && (
                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                              <button
                                onClick={() => { setEditingEvent(event); setShowForm(true) }}
                                className="p-1 rounded hover:bg-bg-raised text-text-muted hover:text-accent transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDelete(event.id)}
                                disabled={deletingId === event.id}
                                className="p-1 rounded hover:bg-danger/10 text-text-muted hover:text-danger transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {event.description && (
                          <p className="text-xs text-text-secondary mt-1 leading-relaxed">{event.description}</p>
                        )}

                        {isDetentionType && (event.days_count || event.amount_fcfa) && (
                          <div className="mt-2 flex gap-3 text-xs">
                            {event.days_count && (
                              <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-400 font-medium">
                                {event.days_count} jour{event.days_count > 1 ? 's' : ''}
                              </span>
                            )}
                            {event.amount_fcfa && (
                              <span className="px-2 py-0.5 rounded bg-danger/10 text-danger font-medium">
                                {formatFCFA(event.amount_fcfa)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <EventFormModal
          tripId={tripId}
          event={editingEvent}
          tripTrucks={tripTrucks}
          availableDrivers={availableDrivers}
          primaryDriverName={primaryDriverName}
          onClose={() => { setShowForm(false); setEditingEvent(null) }}
          onSaved={refreshEvents}
        />
      )}
    </div>
  )
}
