import { useEffect } from 'react'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import { ensureTeacherRow } from '../utils/ensureTeacherRow'

// Renders nothing. When a teacher is signed in, it makes sure
// they have a row in the teachers table.
export default function EnsureTeacher() {
  const { isLoaded, isSignedIn, user } = useUser()
  const supabase = useSupabase()

  useEffect(() => {
    // Wait until Clerk has finished loading and someone is signed in
    if (!isLoaded || !isSignedIn || !user || user.publicMetadata.role !== 'teacher') return
    const teacher = user

    async function ensureTeacher() {
      const { error } = await ensureTeacherRow(supabase, teacher)
      if (error) console.error('Could not create teacher row:', error)
    }

    void ensureTeacher()
  }, [isLoaded, isSignedIn, user, supabase])

  return null
}