'use client'

import * as React from 'react'
import { Button } from '@/components/ui/Button'
import { TableSkeleton } from '@/components/ui/Skeleton'
import { Truck, BarChart3, Building2, CalendarDays, ArrowUpDown, TrendingUp, MapPin, User, Package, FileText } from 'lucide-react'
import Link from 'next/link'

interface RegistryJourney {
  id: string
  trip_id: string
  trip_reference: string
  departure_date: string | null
  port_departure_date: string | null
  arrival_date: string | null
  origin: string
  destination: string
  plate: string
  is_own_truck: boolean
  transport_company?: string | null
  driver_name?: string | null
  driver_phone?: string | null
  cargo_description?: string | null
  cargo_weight_kg?: number | null
  bl_references?: string | null
  client_name?: string | null
  loading_location?: string | null
  unloading_date?: string | null
  is_external_bl?: boolean
}

interface RegistryEntry {
  id: string
  plate: string
  is_own_truck: boolean
  brand?: string | null
  transport_company?: string | null
  first_seen_at: string
  last_seen_at: string
  trip_count: number
  year_trip_count: number
}

export default function RegistreCamionsPage() {
  const [data, setData] = React.useState<RegistryEntry[]>([])
  const [journeys, setJourneys] = React.useState<RegistryJourney[]>([])
  const [year, setYear] = React.useState(new Date().getFullYear().toString())
  const [isLoading, setIsLoading] = React.useState(true)
  const [sortField, setSortField] = React.useState<'year_trip_count' | 'plate' | 'last_seen_at'>('year_trip_count')
  const [sortAsc, setSortAsc] = React.useState(false)

  const fetchData = React.useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch(`/api/data/camions/registre?year=${year}`, { credentials: 'include' })
      if (res.ok) {
        const json = await res.json()
        setData(json.data || [])
        setJourneys(json.journeys || [])
      }
    } finally {
      setIsLoading(false)
    }
  }, [year])

  React.useEffect(() => {
    fetchData()
  }, [fetchData])

  const sorted = React.useMemo(() => {
    const list = [...data]
    list.sort((a, b) => {
      let valA: any, valB: any
      if (sortField === 'year_trip_count') { valA = a.year_trip_count; valB = b.year_trip_count }
      else if (sortField === 'plate') { valA = a.plate; valB = b.plate }
      else { valA = a.last_seen_at; valB = b.last_seen_at }

      if (typeof valA === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
      }
      return sortAsc ? valA - valB : valB - valA
    })
    return list
  }, [data, sortField, sortAsc])

  const ownCount = data.filter(d => d.is_own_truck).length
  const thirdPartyCount = data.filter(d => !d.is_own_truck).length
  const totalTrips = data.reduce((sum, d) => sum + d.year_trip_count, 0)

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - i))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-syne font-bold text-text-primary">
            Registre Global des Véhicules
          </h1>
          <p className="text-text-secondary mt-1">
            Tous les camions qui transitent — propres et sous-traitants
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="form-control">
            <select
              value={year}
              onChange={e => setYear(e.target.value)}
              className="select select-bordered select-sm bg-bg-surface border-border-base"
            >
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <Link href="/dashboard/camions">
            <Button variant="outline" size="sm">
              <Truck className="w-4 h-4 mr-2" /> Notre Flotte
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-bg-card rounded-2xl p-5 border border-border-base shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
              <Truck className="w-4 h-4 text-accent" />
            </div>
          </div>
          <p className="text-2xl font-syne font-bold text-text-primary">{data.length}</p>
          <p className="text-xs text-text-muted mt-1">Véhicules uniques</p>
        </div>

        <div className="bg-bg-card rounded-2xl p-5 border border-border-base shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-success/20 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-success" />
            </div>
          </div>
          <p className="text-2xl font-syne font-bold text-text-primary">{totalTrips}</p>
          <p className="text-xs text-text-muted mt-1">Voyages en {year}</p>
        </div>

        <div className="bg-bg-card rounded-2xl p-5 border border-border-base shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-purple-400" />
            </div>
          </div>
          <p className="text-2xl font-syne font-bold text-text-primary">{ownCount}</p>
          <p className="text-xs text-text-muted mt-1">Notre flotte</p>
        </div>

        <div className="bg-bg-card rounded-2xl p-5 border border-border-base shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-warning/20 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-warning" />
            </div>
          </div>
          <p className="text-2xl font-syne font-bold text-text-primary">{thirdPartyCount}</p>
          <p className="text-xs text-text-muted mt-1">Sous-traitants</p>
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <TableSkeleton rows={10} cols={5} />
      ) : (
        <div className="bg-bg-card rounded-2xl border border-border-base shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-bg-surface text-text-secondary font-medium border-b border-border-base">
                <tr>
                  <th className="px-6 py-4 cursor-pointer select-none" onClick={() => toggleSort('plate')}>
                    <div className="flex items-center gap-1">
                      Immatriculation
                      <ArrowUpDown className="w-3 h-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4">Type</th>
                  <th className="px-6 py-4">Transporteur</th>
                  <th className="px-6 py-4 cursor-pointer select-none" onClick={() => toggleSort('year_trip_count')}>
                    <div className="flex items-center gap-1">
                      Voyages {year}
                      <ArrowUpDown className="w-3 h-3 opacity-50" />
                    </div>
                  </th>
                  <th className="px-6 py-4 cursor-pointer select-none" onClick={() => toggleSort('last_seen_at')}>
                    <div className="flex items-center gap-1">
                      Dernière activité
                      <ArrowUpDown className="w-3 h-3 opacity-50" />
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-base">
                {sorted.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-text-muted">
                      Aucun véhicule actif dans le registre pour {year}.
                    </td>
                  </tr>
                ) : (
                  sorted.map(entry => (
                    <tr key={entry.id} className="hover:bg-bg-raised/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Truck className="w-4 h-4 text-text-muted" />
                          <span className="font-semibold text-text-primary">{entry.plate}</span>
                        </div>
                        {entry.brand && <p className="text-xs text-text-muted mt-0.5 pl-6">{entry.brand}</p>}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                          entry.is_own_truck
                            ? 'bg-accent/20 text-accent'
                            : 'bg-warning/20 text-warning'
                        }`}>
                          {entry.is_own_truck ? 'Notre flotte' : 'Sous-traitant'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-text-secondary">
                        {entry.transport_company || (entry.is_own_truck ? 'Interne' : '-')}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-syne font-bold text-text-primary text-base">
                          {entry.year_trip_count}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-text-muted text-xs">
                        {entry.last_seen_at
                          ? new Date(entry.last_seen_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
                          : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isLoading && (
        <div className="bg-bg-card rounded-2xl border border-border-base shadow-sm overflow-hidden">
          <div className="p-5 border-b border-border-base">
            <h2 className="text-lg font-syne font-semibold text-text-primary">Historique détaillé des voyages</h2>
            <p className="text-xs text-text-muted mt-1">Une ligne par camion enregistré sur chaque voyage.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-bg-surface text-text-secondary font-medium border-b border-border-base">
                <tr>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4">Voyage / trajet</th>
                  <th className="px-5 py-4">Camion</th>
                  <th className="px-5 py-4">Chauffeur</th>
                  <th className="px-5 py-4">Marchandise</th>
                  <th className="px-5 py-4">Client / BL</th>
                  <th className="px-5 py-4">Chargement</th>
                  <th className="px-5 py-4">Déchargement</th>
                  <th className="px-5 py-4">Sortie du port</th>
                  <th className="px-5 py-4">Arrivée Bamako</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-base">
                {journeys.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-6 py-12 text-center text-text-muted">
                      Aucun camion enregistré dans les voyages de {year}.
                    </td>
                  </tr>
                ) : journeys.map(journey => (
                  <tr key={journey.id} className="hover:bg-bg-raised/50 transition-colors">
                    <td className="px-5 py-4 text-text-secondary">
                      {journey.departure_date
                        ? new Date(`${journey.departure_date}T00:00:00`).toLocaleDateString('fr-FR')
                        : '-'}
                    </td>
                    <td className="px-5 py-4">
                      <Link href={`/dashboard/voyages/${journey.trip_id}`} className="font-semibold text-accent hover:underline">
                        {journey.trip_reference}
                      </Link>
                      <p className="text-xs text-text-muted mt-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />{journey.origin} → {journey.destination}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Truck className="w-4 h-4 text-text-muted" />
                        <span className="font-semibold text-text-primary">{journey.plate}</span>
                      </div>
                      <p className="text-xs text-text-muted mt-1">
                        {journey.is_own_truck ? 'Notre flotte' : journey.transport_company || 'Sous-traitant'}
                      </p>
                      {journey.is_external_bl && (
                        <span className="inline-flex mt-1 text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400">BL tiers</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {journey.driver_name ? (
                        <div>
                          <p className="text-text-primary flex items-center gap-1"><User className="w-3 h-3" />{journey.driver_name}</p>
                          {journey.driver_phone && <p className="text-xs text-text-muted mt-1">{journey.driver_phone}</p>}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="px-5 py-4">
                      {journey.cargo_description ? (
                        <div>
                          <p className="text-text-primary flex items-center gap-1"><Package className="w-3 h-3" />{journey.cargo_description}</p>
                          {journey.cargo_weight_kg && <p className="text-xs text-text-muted mt-1">{journey.cargo_weight_kg} kg</p>}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-text-primary">{journey.client_name || '-'}</p>
                      {journey.bl_references && (
                        <p className="text-xs text-text-muted mt-1 flex items-center gap-1"><FileText className="w-3 h-3" />{journey.bl_references}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-text-secondary">
                      {journey.loading_location || '-'}
                    </td>
                    <td className="px-5 py-4 text-text-secondary">
                      {journey.unloading_date
                        ? new Date(`${journey.unloading_date}T00:00:00`).toLocaleDateString('fr-FR')
                        : '-'}
                    </td>
                    <td className="px-5 py-4 text-text-secondary">
                      {journey.port_departure_date
                        ? new Date(`${journey.port_departure_date}T00:00:00`).toLocaleDateString('fr-FR')
                        : '-'}
                    </td>
                    <td className="px-5 py-4 text-text-secondary">
                      {journey.arrival_date
                        ? new Date(`${journey.arrival_date}T00:00:00`).toLocaleDateString('fr-FR')
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
