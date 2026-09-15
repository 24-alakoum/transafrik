# MEMORY.md - TransAfrik Application Memory

## 📌 Application Summary
**TransAfrik** is the core Next.js 15 application for the FlotAfrik platform.

---

## 🛠️ Stack & Directory Structure
- `app/api/data/*` - REST API endpoints serving JSON to client-side TanStack Query hooks.
- `app/dashboard/*` - Server & Client routes for all dashboard features:
  - `clients/` (Client management & ledger)
  - `camions/` (Truck fleet management)
  - `chauffeurs/` (Driver roster & licensing)
  - `voyages/` (Trips & logistics dispatches)
  - `depenses/` (Expenses & accounting)
  - `colis/` (Cargo & parcels)
  - `bons/` (Delivery receipts & invoices)
- `lib/queries/` - React Query custom hooks (`hooks.ts`) and query keys (`keys.ts`).
- `lib/supabase/` - Supabase client & server instances (`client.ts`, `server.ts`).

---

## 🔄 Revalidation & Redirection Pattern
When mutating data in form pages (such as `/dashboard/clients/nouveau`):
1. **Server Actions** call `revalidatePath('/dashboard/<feature>')` and `revalidatePath('/api/data/<feature>')`.
2. **Client Components** execute:
   ```ts
   await queryClient.invalidateQueries({ queryKey: queryKeys.<feature>.all() })
   router.push('/dashboard/<feature>')
   router.refresh()
   ```
This guarantees real-time client UI sync immediately upon redirection.
