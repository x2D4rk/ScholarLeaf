import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { useSession } from '@clerk/react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let currentSession: ReturnType<typeof useSession>['session'] = null

const SupabaseContext = createContext<SupabaseClient | null>(null)

// Creates one Supabase client for the whole app. It attaches the signed-in
// user's Clerk token to every request. The token is read through a module variable so the
// client keeps a stable identity when the Clerk session object changes.
export function SupabaseProvider({ children }: { children: ReactNode }) {
  const { session } = useSession()

  // A layout effect runs before any child's data-loading effect, so the token
  // getter never sees a stale session.
  useLayoutEffect(() => {
    currentSession = session
  }, [session])

  const [client] = useState(() =>
    createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      {
        accessToken: async () => (await currentSession?.getToken()) ?? null,
      },
    ),
  )

  return <SupabaseContext.Provider value={client}>{children}</SupabaseContext.Provider>
}

// Returns the shared Supabase client. Use this inside components.
// eslint-disable-next-line react-refresh/only-export-components
export function useSupabase() {
  const client = useContext(SupabaseContext)
  if (!client) throw new Error('useSupabase must be used inside <SupabaseProvider>')
  return client
}
