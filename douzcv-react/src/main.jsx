import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useNavigate } from 'react-router-dom'
import { ClerkProvider } from '@clerk/react'
import { frFR } from '@clerk/localizations'
import './views/styles/index.css'
import './views/styles/theme-mission.css'
import App from './views/App.jsx'
// Finitions mobiles : chargées après les styles des composants (App.jsx importe mobile-navigation.css)
import './views/styles/mobile-polish.css'
import CloudSync from './views/components/CloudSync.jsx'

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

if (!CLERK_PUBLISHABLE_KEY) {
  throw new Error('VITE_CLERK_PUBLISHABLE_KEY manquante : ajoutez-la dans douzcv-react/.env.')
}

// Clerk navigue avec le routeur de l'application : connexion, inscription, retour Google
// et vérification anti-robot restent dans douzCv (jamais sur la page hébergée de Clerk).
function ClerkWithRouter({ children }) {
  const navigate = useNavigate()
  return (
    <ClerkProvider
      publishableKey={CLERK_PUBLISHABLE_KEY}
      localization={frFR}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/connexion"
      signUpUrl="/inscription"
      signInFallbackRedirectUrl="/modeles"
      signUpFallbackRedirectUrl="/modeles"
      afterSignOutUrl="/connexion"
      appearance={{ variables: { colorPrimary: '#1B3041', fontFamily: 'Inter, system-ui, sans-serif' } }}
    >
      {children}
    </ClerkProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ClerkWithRouter>
        <CloudSync />
        <App />
      </ClerkWithRouter>
    </BrowserRouter>
  </StrictMode>,
)
