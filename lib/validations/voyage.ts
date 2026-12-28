import { z } from 'zod'

// ── Schéma voyage ────────────────────────────────────
export const voyageSchema = z.object({
  origin: z.string().min(2, 'Origine requise (min 2 caractères)'),
  destination: z.string().min(2, 'Destination requise (min 2 caractères)'),
  client_id: z.string().uuid('Client invalide').or(z.literal('')).optional().nullable().transform(val => val === '' ? null : val),
  truck_id: z.string().uuid('Camion invalide').or(z.literal('')).optional().nullable().transform(val => val === '' ? null : val),
  driver_id: z.string().uuid('Chauffeur invalide').or(z.literal('')).optional().nullable().transform(val => val === '' ? null : val),
  truck_source: z.enum(['own', 'third_party']).optional(),
  third_party_plate: z.string().max(20).optional().nullable(),
  transport_company: z.string().max(150).optional().nullable(),
  third_party_driver_name: z.string().max(150).optional().nullable(),
  third_party_driver_phone: z.string().max(30).optional().nullable(),
  cargo_type: z.string().optional().nullable(),
  cargo_weight_kg: z.coerce
    .number()
    .min(0, 'Poids invalide')
    .optional()
    .nullable(),
  cargo_desc: z.string().max(500).optional().nullable(),
  departure_date: z.string().optional().nullable().transform(val => val === '' ? null : val),
  port_arrival_date: z.string().optional().nullable().transform(val => val === '' ? null : val),
  port_departure_date: z.string().optional().nullable().transform(val => val === '' ? null : val),
  arrival_date: z.string().optional().nullable().transform(val => val === '' ? null : val),
  aller_days: z.coerce.number().min(0).optional().nullable(),
  retour_days: z.coerce.number().min(0).optional().nullable(),
  revenue_fcfa: z.coerce
    .number()
    .min(0, 'Montant invalide')
    .default(0),
  frais_aller_fcfa: z.coerce
    .number()
    .min(0, 'Montant invalide')
    .default(0)
    .optional(),
  frais_retour_fcfa: z.coerce
    .number()
    .min(0, 'Montant invalide')
    .default(0)
    .optional(),
  status: z
    .enum(['draft', 'loading', 'in_transit', 'delivered', 'cancelled', 'disputed'])
    .default('draft'),
  notes: z.string().max(1000).optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.truck_source === 'own' && !data.truck_id) {
    ctx.addIssue({
      code: 'custom',
      path: ['truck_id'],
      message: 'Sélectionnez un camion de votre flotte',
    })
  }

  if (data.truck_source === 'third_party' && !data.third_party_plate?.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['third_party_plate'],
      message: 'Immatriculation du camion tiers requise',
    })
  }
})

export type VoyageInput = z.infer<typeof voyageSchema>

// ── Schéma ligne de voyage ───────────────────────────
export const tripLineSchema = z.object({
  description: z.string().min(1, 'Description requise'),
  quantity: z.coerce.number().positive('Quantité doit être positive').default(1),
  unit: z.string().default('unité'),
  unit_price_fcfa: z.coerce.number().min(0, 'Prix invalide').default(0),
  sort_order: z.number().default(0),
})

export type TripLineInput = z.infer<typeof tripLineSchema>
