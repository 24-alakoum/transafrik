import { z } from 'zod'

export const tripTruckSchema = z.object({
  plate: z.string().min(2, 'Immatriculation requise').max(20),
  is_own_truck: z.boolean().default(false),
  driver_name: z.string().max(150).optional().nullable(),
  driver_phone: z.string().max(30).optional().nullable(),
  transport_company: z.string().max(150).optional().nullable(),
  cargo_description: z.string().max(500).optional().nullable(),
  cargo_weight_kg: z.coerce.number().min(0).optional().nullable(),
  bl_references: z.string().max(500).optional().nullable(),
  client_name: z.string().max(150).optional().nullable(),
  loading_location: z.string().max(250).optional().nullable(),
  unloading_date: z.string().optional().nullable(),
  is_external_bl: z.boolean().default(false),
})

export type TripTruckInput = z.input<typeof tripTruckSchema>
