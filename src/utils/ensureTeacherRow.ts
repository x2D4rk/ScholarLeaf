import type { SupabaseClient } from '@supabase/supabase-js'

type TeacherAccount = {
  id: string
  fullName: string | null
  firstName: string | null
}

export async function ensureTeacherRow(
  supabase: SupabaseClient,
  teacher: TeacherAccount,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('teachers').upsert(
    {
      id: teacher.id,
      name: teacher.fullName || teacher.firstName || 'Teacher',
    },
    { onConflict: 'id', ignoreDuplicates: true },
  )

  return { error: error?.message ?? null }
}
