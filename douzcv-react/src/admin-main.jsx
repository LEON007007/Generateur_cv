import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/react'
import { frFR } from '@clerk/localizations'
import './views/styles/theme-mission.css'
import './views/styles/mes-cv.css'
import './admin/admin.css'
import './views/styles/lists.css'
import AdminApp from './admin/AdminApp.jsx'
import './pointer.js'

// Application Administration, publiée sur son propre projet Vercel (dossier admin/ à la racine).
// Même compte Clerk que le site : le serveur vérifie ADMIN_USER_IDS à chaque appel.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY} localization={frFR} afterSignOutUrl="/">
        <AdminApp />
      </ClerkProvider>
    </HashRouter>
  </StrictMode>,
)
