import { useMemo } from 'react'
import { useSession } from '@clerk/react'
import { createClient } from '@supabase/supabase-js'

// Returns a Supabase client that attaches the signed-in teacher's
// Clerk token to every request. Use this inside components.
export function useSupabase() {
  const { session } = useSession()

  return useMemo(
    () =>
      createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        {
          // Supabase calls this before each request to get the token
          accessToken: async () => (await session?.getToken()) ?? null,
        }
      ),
    [session]
  )
}