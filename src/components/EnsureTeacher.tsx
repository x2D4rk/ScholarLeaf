import { useEffect } from 'react'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'

// Renders nothing. When a teacher is signed in, it makes sure
// they have a row in the teachers table.
export default function EnsureTeacher() {
  const { isLoaded, isSignedIn, user } = useUser()
  const supabase = useSupabase()

  useEffect(() => {
    // Wait until Clerk has finished loading and someone is signed in
    if (!isLoaded || !isSignedIn || !user) return

    async function ensureTeacher() {
      const { error } = await supabase.from('teachers').upsert(
        {
          id: user!.id, // the Clerk user id
          name: user!.fullName || user!.firstName || 'Teacher',
        },
        // If a row with this id already exists, do nothing
        { onConflict: 'id', ignoreDuplicates: true }
      )

      if (error) console.error('Could not create teacher row:', error)
    }

    ensureTeacher()
  }, [isLoaded, isSignedIn, user, supabase])

  return null
}