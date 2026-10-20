import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * GET /api/data/voyages/[id]/trucks
 * Retourne les camions enregistrés pour un voyage (propres + tiers)
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { id } = await params

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
    }

    const { data: userData } = (await supabase
      .from('users')
      .select('company_id')
      .eq('id', user.id)
      .single()) as any

    const { data: trucks, error } = await (supabase
      .from('trip_trucks') as any)
      .select('*')
      .eq('trip_id', id)
      .eq('company_id', userData?.company_id)
      .order('created_at', { ascending: true })

    if (error) throw error

    return NextResponse.json({ data: trucks || [] })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
