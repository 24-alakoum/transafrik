import { z } from 'zod'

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
  trip_truck_id: z.preprocess(
    (value) => value === '' ? null : value,
    z.string().uuid().optional().nullable()
  ),
  driver_name: z.string().min(1, 'Chauffeur requis').max(120),
  location: z.string().max(200).optional().nullable(),
  event_date: z.string().min(1, 'Date requise'),
  event_time: z.string().optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  amount_fcfa: z.coerce.number().min(0).optional().nullable(),
  days_count: z.coerce.number().min(0).optional().nullable(),
  is_billable: z.boolean().default(false),
})

export type TripEventInput = z.input<typeof tripEventSchema>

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
