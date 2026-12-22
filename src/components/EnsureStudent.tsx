import { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { useSupabase } from '../hooks/useSupabase'
import { ensureStudentRow } from '../utils/ensureStudentRow'
import { isStudentRole } from '../utils/roles'

// Renders nothing. A signed-in user without a teacher/admin role gets a
// student row linked to their Clerk account.
export default function EnsureStudent() {
  const { isLoaded, isSignedIn, user } = useUser()
  const supabase = useSupabase()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !user) return

    if (!isStudentRole(user.publicMetadata.role)) return

    const student = user

    async function ensureStudent() {
      const { error } = await ensureStudentRow(supabase, student)

      if (error) {
        console.error('Could not create student row:', error)
        setErrorMessage(error)
      } else {
        setErrorMessage(null)
      }
    }

    ensureStudent()
  }, [isLoaded, isSignedIn, user, supabase])

  if (errorMessage) {
    return <p role="alert">Could not create student row: {errorMessage}</p>
  }

  return null
}
