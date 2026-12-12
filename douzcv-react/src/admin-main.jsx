import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider, SignIn, useAuth } from '@clerk/react'
import { frFR } from '@clerk/localizations'
import './views/styles/index.css'
import './views/styles/theme-mission.css'
import Admin from './views/pages/Admin.jsx'

// Application Administration, publiée sur son propre projet Vercel (dossier admin/ à la racine).
// Même compte Clerk que le site : le serveur vérifie ADMIN_USER_IDS à chaque appel.
function AdminApp() {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded) return null
  if (!isSignedIn) {
    return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}><SignIn routing="hash" /></main>
  }
  return <Admin />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY} localization={frFR} afterSignOutUrl="/">
        <AdminApp />
      </ClerkProvider>
    </BrowserRouter>
  </StrictMode>,
)
