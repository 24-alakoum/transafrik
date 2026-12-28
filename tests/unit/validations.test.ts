import { describe, it, expect } from 'vitest'
import { registerSchema } from '../../lib/validations/auth'
import { voyageSchema } from '../../lib/validations/voyage'
import { camionSchema } from '../../lib/validations/camion'
import { tripEventSchema } from '../../lib/validations/trip-event'

describe('Validations', () => {
  describe('registerSchema', () => {
    it('validates a correct payload', () => {
      const payload = {
        companyName: 'Test Corp',
        fullName: 'John Doe',
        email: 'test@example.com',
        password: 'Password1234!',
        confirmPassword: 'Password1234!',
        rgpdConsent: true,
        country: 'ML'
      }
      expect(registerSchema.safeParse(payload).success).toBe(true)
    })

    it('rejects missing terms', () => {
      const payload = {
        companyName: 'Test Corp',
        fullName: 'John Doe',
        email: 'test@example.com',
        password: 'Password1234!',
        confirmPassword: 'Password1234!',
        rgpdConsent: false,
        country: 'ML'
      }
      expect(registerSchema.safeParse(payload).success).toBe(false)
    })
  })

  describe('voyageSchema', () => {
    it('validates a minimum valid voyage', () => {
      const payload = {
        origin: 'Bamako',
        destination: 'Dakar',
        status: 'draft'
      }
      expect(voyageSchema.safeParse(payload).success).toBe(true)
    })

    it('rejects without origin', () => {
      const payload = {
        destination: 'Dakar',
        status: 'draft'
      }
      expect(voyageSchema.safeParse(payload).success).toBe(false)
    })
  })
  
  describe('camionSchema', () => {
    it('validates a valid truck', () => {
      const payload = {
        plate: 'AB-1234-MD',
        brand: 'Mercedes',
        status: 'available',
        fuel_type: 'diesel'
      }
      expect(camionSchema.safeParse(payload).success).toBe(true)
    })
  })

  describe('tripEventSchema', () => {
    it('accepts an event associated with a trip truck', () => {
      const payload = {
        event_type: 'port_departure',
        trip_truck_id: '4db2fd49-7a90-46e7-a3a6-f4d1dffd3898',
        driver_name: 'Amadou',
        event_date: '2026-12-28',
      }
      expect(tripEventSchema.safeParse(payload).success).toBe(true)
    })

    it('allows an event without a truck association', () => {
      const payload = {
        event_type: 'return',
        driver_name: 'Amadou',
        event_date: '2026-12-28',
      }
      expect(tripEventSchema.safeParse(payload).success).toBe(true)
    })

    it('normalizes an empty truck selection', () => {
      const payload = {
        event_type: 'return',
        trip_truck_id: '',
        driver_name: 'Amadou',
        event_date: '2026-12-28',
      }
      const parsed = tripEventSchema.safeParse(payload)
      expect(parsed.success).toBe(true)
      if (parsed.success) {
        expect(parsed.data.trip_truck_id).toBeNull()
      }
    })
  })
})
