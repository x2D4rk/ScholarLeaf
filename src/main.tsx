import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ClerkProvider } from '@clerk/react'
import { SupabaseProvider } from './hooks/useSupabase'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ClerkProvider>
      <SupabaseProvider>
        <App />
      </SupabaseProvider>
    </ClerkProvider>
  </StrictMode>,
)
