import type { SupabaseClient } from '@supabase/supabase-js'

type StudentAccount = {
  id: string
  firstName: string | null
  lastName: string | null
}

type EnsureStudentRowResult =
  | { studentId: number; error: null }
  | { studentId: null; error: string }

export async function ensureStudentRow(
  supabase: SupabaseClient,
  user: StudentAccount,
): Promise<EnsureStudentRowResult> {
  const { error: upsertError } = await supabase.from('students').upsert(
    {
      clerk_user_id: user.id,
      first_name: user.firstName ?? '',
      last_name: user.lastName ?? '',
    },
    { onConflict: 'clerk_user_id', ignoreDuplicates: true },
  )

  if (upsertError) return { studentId: null, error: upsertError.message }

  const { data, error } = await supabase
    .from('students')
    .select('id')
    .eq('clerk_user_id', user.id)
    .maybeSingle()

  if (error) return { studentId: null, error: error.message }
  if (!data) return { studentId: null, error: 'Student row was not available after signup.' }

  return { studentId: data.id, error: null }
}
