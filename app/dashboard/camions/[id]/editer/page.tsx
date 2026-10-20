import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { EditCamionForm } from './EditCamionForm'

export default async function EditerCamionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  
  const supabase = await createClient()
  const { data: camion } = await supabase
    .from('trucks')
    .select('*')
    .eq('id', id)
    .single()

  if (!camion) {
    notFound()
  }

  return <EditCamionForm initialData={camion} camionId={id} />
}
