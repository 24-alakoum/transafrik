import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * GET /api/data/voyages/[id]/events
 * Retourne tous les événements d'un voyage (timeline maritime)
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

    const { data: events, error } = await supabase
      .from('trip_events')
      .select('*')
      .eq('trip_id', id)
      .eq('company_id', userData?.company_id)
      .order('event_date', { ascending: true })
      .order('event_time', { ascending: true }) as any

    if (error) throw error

    return NextResponse.json({ data: events || [] })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
