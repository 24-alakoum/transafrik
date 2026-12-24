'use client'

import * as React from 'react'
import { Timer, BadgeAlert, AlertCircle, TrendingDown } from 'lucide-react'
import { formatFCFA, formatDate, formatTime } from '@/lib/utils'

interface TripEvent {
  id: string
  event_type: string
  location?: string | null
  event_date: string
  event_time?: string | null
  description?: string | null
  amount_fcfa?: number | null
  days_count?: number | null
  is_billable?: boolean
}

interface DetentionHistoryProps {
  events: TripEvent[]
}

/**
 * Affiche l'historique permanent des détentions et surestaries.
 * Cette section reste visible même après la clôture du voyage.
 */
export function DetentionHistory({ events }: DetentionHistoryProps) {
  // Filtrer uniquement les événements de détention/surestaries
  const detentionEvents = events.filter(e =>
    ['detention_start', 'detention_end', 'demurrage_start', 'demurrage_end'].includes(e.event_type)
  )

  if (detentionEvents.length === 0) return null

  // Calculer les totaux
  const detentionItems = detentionEvents.filter(e =>
    ['detention_start', 'detention_end'].includes(e.event_type)
  )
  const demurrageItems = detentionEvents.filter(e =>
    ['demurrage_start', 'demurrage_end'].includes(e.event_type)
  )

  const totalDetentionDays = detentionItems.reduce((sum, e) => sum + (e.days_count || 0), 0)
  const totalDetentionAmount = detentionItems.reduce((sum, e) => sum + Number(e.amount_fcfa || 0), 0)
  const totalDemurrageDays = demurrageItems.reduce((sum, e) => sum + (e.days_count || 0), 0)
  const totalDemurrageAmount = demurrageItems.reduce((sum, e) => sum + Number(e.amount_fcfa || 0), 0)
  const totalAmount = totalDetentionAmount + totalDemurrageAmount
  const hasBillable = detentionEvents.some(e => e.is_billable)

  return (
    <div className="bg-bg-card rounded-2xl border border-orange-500/20 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-5 border-b border-orange-500/10 bg-orange-500/5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/20 flex items-center justify-center">
            <AlertCircle className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h3 className="text-base font-syne font-semibold text-text-primary">
              Historique Détentions & Surestaries
            </h3>
            <p className="text-xs text-orange-400">
              Conservé définitivement — même après la clôture du voyage
            </p>
          </div>
        </div>
        {totalAmount > 0 && (
          <div className="text-right">
            <p className="text-xs text-text-muted">Coût total</p>
            <p className="text-lg font-syne font-bold text-danger">{formatFCFA(totalAmount)}</p>
          </div>
        )}
      </div>

      <div className="p-5 space-y-5">
        {/* Summary KPIs */}
        <div className="grid grid-cols-2 gap-4">
          {/* Détentions */}
          <div className="bg-orange-500/10 rounded-xl p-4 border border-orange-500/20">
            <div className="flex items-center gap-2 mb-2">
              <Timer className="w-4 h-4 text-orange-400" />
              <span className="text-xs font-semibold text-orange-400 uppercase tracking-wide">Détentions</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-syne font-bold text-text-primary">{totalDetentionDays}</span>
              <span className="text-xs text-text-muted">jour{totalDetentionDays !== 1 ? 's' : ''}</span>
            </div>
            {totalDetentionAmount > 0 && (
              <p className="text-sm font-semibold text-danger mt-1">{formatFCFA(totalDetentionAmount)}</p>
            )}
          </div>

          {/* Surestaries */}
          <div className="bg-red-600/10 rounded-xl p-4 border border-red-600/20">
            <div className="flex items-center gap-2 mb-2">
              <BadgeAlert className="w-4 h-4 text-red-400" />
              <span className="text-xs font-semibold text-red-400 uppercase tracking-wide">Surestaries</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-syne font-bold text-text-primary">{totalDemurrageDays}</span>
              <span className="text-xs text-text-muted">jour{totalDemurrageDays !== 1 ? 's' : ''}</span>
            </div>
            {totalDemurrageAmount > 0 && (
              <p className="text-sm font-semibold text-danger mt-1">{formatFCFA(totalDemurrageAmount)}</p>
            )}
          </div>
        </div>

        {hasBillable && (
          <div className="flex items-center gap-2 text-xs text-orange-400 bg-orange-500/10 rounded-lg px-3 py-2">
            <TrendingDown className="w-3.5 h-3.5" />
            Certains frais sont marqués comme facturables au client
          </div>
        )}

        {/* Detailed list */}
        <div className="space-y-2">
          {detentionEvents.map(event => {
            const isDetention = event.event_type.startsWith('detention')
            const isDemurrage = event.event_type.startsWith('demurrage')
            const isStart = event.event_type.endsWith('_start')

            return (
              <div
                key={event.id}
                className={`flex items-start justify-between p-3 rounded-lg border text-sm ${
                  isDemurrage
                    ? 'bg-red-600/5 border-red-600/15'
                    : 'bg-orange-500/5 border-orange-500/15'
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                    isDemurrage ? 'bg-red-400' : 'bg-orange-400'
                  }`} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-text-primary">
                        {isDetention ? 'Détention' : 'Surestaries'} — {isStart ? 'Début' : 'Fin'}
                      </span>
                      {event.is_billable && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-orange-500/20 text-orange-400 rounded font-medium">Facturable</span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">
                      {formatDate(event.event_date)}
                      {event.event_time && ` à ${formatTime(event.event_time)}`}
                      {event.location && ` · ${event.location}`}
                    </p>
                    {event.description && (
                      <p className="text-xs text-text-secondary mt-1">{event.description}</p>
                    )}
                  </div>
                </div>
                <div className="text-right flex-shrink-0 ml-4">
                  {event.days_count != null && event.days_count > 0 && (
                    <p className="text-sm font-semibold text-text-primary">
                      {event.days_count} j.
                    </p>
                  )}
                  {event.amount_fcfa != null && Number(event.amount_fcfa) > 0 && (
                    <p className="text-xs font-semibold text-danger">
                      {formatFCFA(event.amount_fcfa)}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
