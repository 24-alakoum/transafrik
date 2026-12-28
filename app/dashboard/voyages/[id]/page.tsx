import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/Badge'
import { TRIP_STATUSES } from '@/lib/constants'
import { formatFCFA, formatDate } from '@/lib/utils'
import { MapPin, Calendar, Truck, User, Building2, Package } from 'lucide-react'
import { VoyageHeaderActions } from '@/components/voyages/VoyageHeaderActions'
import { BeneficeVoyageCard } from '@/components/voyages/BeneficeVoyageCard'
import { TripTimeline } from '@/components/voyages/TripTimeline'
import { DetentionHistory } from '@/components/voyages/DetentionHistory'
import { TripTrucksPanel } from '@/components/voyages/TripTrucksPanel'

export default async function VoyageDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const supabase = await createClient()
  const { id } = await params

  const { data: trip } = (await supabase
    .from('trips')
    .select(`
      *,
      clients(name, phone, email),
      trucks(plate, brand),
      drivers(full_name, phone),
      expenses(*),
      revenues(*)
    `)
    .eq('id', id)
    .single()) as any

  if (!trip) {
    notFound()
  }

  // Fetch trip events (timeline + détentions)
  const { data: events } = (await supabase
    .from('trip_events')
    .select('*')
    .eq('trip_id', id)
    .order('event_date', { ascending: true })
    .order('event_time', { ascending: true })) as any

  // Fetch trip trucks (propres + tiers)
  const { data: tripTrucks } = (await supabase
    .from('trip_trucks')
    .select('*')
    .eq('trip_id', id)
    .order('created_at', { ascending: true })) as any

  const tripEvents = events || []
  const tripTrucksList = tripTrucks || []
  const availableDrivers = Array.from(new Set([
    trip.drivers?.full_name,
    ...tripTrucksList.map((truck: any) => truck.driver_name),
  ].filter((name): name is string => Boolean(name?.trim()))))
  const isClosed = ['delivered', 'cancelled'].includes(trip.status)
  const statusInfo = TRIP_STATUSES[trip.status as keyof typeof TRIP_STATUSES]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl lg:text-3xl font-syne font-bold text-text-primary">
              Voyage {trip.reference}
            </h1>
            <Badge variant={statusInfo.color as any}>{statusInfo.label}</Badge>
          </div>
          <p className="text-text-secondary">
            Créé le {formatDate(trip.created_at)}
          </p>
        </div>
        <VoyageHeaderActions
          tripId={trip.id}
          reference={trip.reference}
          currentStatus={trip.status}
        />
      </div>

      {/* Card Bénéfice Voyage */}
      <BeneficeVoyageCard trip={trip} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Colonne gauche (Infos + Timeline) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-bg-card rounded-2xl p-6 border border-border-base shadow-sm">
            <h2 className="text-lg font-syne font-semibold text-text-primary mb-6">Itinéraire & Marchandise</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div className="flex gap-3">
                  <div className="mt-1"><MapPin className="w-5 h-5 text-accent" /></div>
                  <div>
                    <p className="text-sm text-text-secondary font-medium">Départ (Bamako)</p>
                    <p className="text-text-primary font-medium">{trip.origin}</p>
                    {trip.departure_date && <p className="text-sm text-text-muted mt-1">{formatDate(trip.departure_date)}</p>}
                  </div>
                </div>
                <div className="ml-2.5 w-0.5 h-6 bg-border-base" />
                <div className="flex gap-3">
                  <div className="mt-1"><MapPin className="w-5 h-5 text-warning" /></div>
                  <div>
                    <p className="text-sm text-text-secondary font-medium">Arrivée au port</p>
                    {trip.port_arrival_date ? <p className="text-sm text-text-muted mt-1">{formatDate(trip.port_arrival_date)}</p> : <p className="text-sm text-text-muted mt-1 italic">Non définie</p>}
                  </div>
                </div>
                <div className="ml-2.5 w-0.5 h-6 bg-border-base" />
                <div className="flex gap-3">
                  <div className="mt-1"><MapPin className="w-5 h-5 text-warning" /></div>
                  <div>
                    <p className="text-sm text-text-secondary font-medium">Sortie du port</p>
                    {trip.port_departure_date ? <p className="text-sm text-text-muted mt-1">{formatDate(trip.port_departure_date)}</p> : <p className="text-sm text-text-muted mt-1 italic">Non définie</p>}
                  </div>
                </div>
                <div className="ml-2.5 w-0.5 h-6 bg-border-base" />
                <div className="flex gap-3">
                  <div className="mt-1"><MapPin className="w-5 h-5 text-success" /></div>
                  <div>
                    <p className="text-sm text-text-secondary font-medium">Retour (Bamako)</p>
                    <p className="text-text-primary font-medium">{trip.destination}</p>
                    {trip.arrival_date && <p className="text-sm text-text-muted mt-1">{formatDate(trip.arrival_date)}</p>}
                  </div>
                </div>
                {(trip.aller_days != null || trip.retour_days != null) && (
                  <div className="mt-4 pt-4 border-t border-border-base flex gap-4">
                    {trip.aller_days != null && (
                      <p className="text-sm text-text-secondary font-medium">Aller : <span className="text-text-primary font-bold">{trip.aller_days} j</span></p>
                    )}
                    {trip.retour_days != null && (
                      <p className="text-sm text-text-secondary font-medium">Retour : <span className="text-text-primary font-bold">{trip.retour_days} j</span></p>
                    )}
                    {(trip.aller_days != null && trip.retour_days != null) && (
                      <p className="text-sm text-text-secondary font-medium pl-4 border-l border-border-base">Total : <span className="text-text-primary font-bold">{trip.aller_days + trip.retour_days} j</span></p>
                    )}
                  </div>
                )}
              </div>
              
              <div className="bg-bg-surface rounded-xl p-4 border border-border-base">
                <div className="flex items-center gap-2 mb-3 text-text-secondary">
                  <Package className="w-4 h-4" />
                  <span className="font-medium text-sm">Marchandise</span>
                </div>
                <p className="text-text-primary font-medium">{trip.cargo_type || 'Non spécifié'}</p>
                {trip.cargo_weight_kg && <p className="text-sm text-text-muted mt-1">{trip.cargo_weight_kg} kg</p>}
              </div>
            </div>
          </div>

          {/* Timeline Maritime */}
          <TripTimeline
            tripId={trip.id}
            initialEvents={tripEvents}
            tripTrucks={tripTrucksList}
            availableDrivers={availableDrivers}
            primaryDriverName={trip.drivers?.full_name}
            isClosed={isClosed}
          />

          {/* Historique Détentions & Surestaries — visible même après clôture */}
          <DetentionHistory events={tripEvents} />

          {/* Camions du voyage (propres + tiers) */}
          <TripTrucksPanel
            tripId={trip.id}
            initialTrucks={tripTrucksList}
            isClosed={isClosed}
          />
        </div>

        {/* Colonne droite (Intervenants + Finances) */}
        <div className="space-y-6">
          <div className="bg-bg-card rounded-2xl p-6 border border-border-base shadow-sm space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2 text-text-secondary">
                <Building2 className="w-4 h-4" />
                <span className="font-medium text-sm">Client</span>
              </div>
              <p className="text-text-primary font-medium">{trip.clients?.name || 'Non assigné'}</p>
              {trip.clients?.phone && <p className="text-sm text-text-muted">{trip.clients.phone}</p>}
            </div>
            
            <div className="divider-dark my-2" />
            
            <div>
              <div className="flex items-center gap-2 mb-2 text-text-secondary">
                <Truck className="w-4 h-4" />
                <span className="font-medium text-sm">Camion</span>
              </div>
              <p className="text-text-primary font-medium">{trip.trucks?.plate || 'Non assigné'}</p>
              {trip.trucks?.brand && <p className="text-sm text-text-muted">{trip.trucks.brand}</p>}
            </div>

            <div className="divider-dark my-2" />
            
            <div>
              <div className="flex items-center gap-2 mb-2 text-text-secondary">
                <User className="w-4 h-4" />
                <span className="font-medium text-sm">Chauffeur</span>
              </div>
              <p className="text-text-primary font-medium">{trip.drivers?.full_name || 'Non assigné'}</p>
              {trip.drivers?.phone && <p className="text-sm text-text-muted">{trip.drivers.phone}</p>}
            </div>
          </div>
          
          <div className="bg-bg-card rounded-2xl p-6 border border-border-base shadow-sm space-y-4">
             <div>
               <p className="text-sm text-text-secondary font-medium mb-1">Prix de prestation (convenu)</p>
               <p className="text-2xl font-syne font-bold text-success">{formatFCFA(trip.revenue_fcfa)}</p>
               <p className="text-xs text-text-muted mt-2">Les charges réelles sont détaillées dans le calcul du bénéfice ci-dessus.</p>
             </div>
          </div>

          {trip.notes && (
            <div className="bg-bg-card rounded-2xl p-5 border border-border-base shadow-sm">
              <p className="text-sm font-semibold text-text-primary mb-2">Notes & Instructions</p>
              <p className="text-sm text-text-secondary whitespace-pre-wrap">{trip.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
