import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useNavigate } from 'react-router-dom'
import { ClerkProvider } from '@clerk/react'
import { frFR } from '@clerk/localizations'
import './views/styles/index.css'
import './views/styles/theme-mission.css'
import './views/styles/lists.css'
import App from './views/App.jsx'
// Finitions mobiles : chargées après les styles des composants (App.jsx importe mobile-navigation.css)
import './views/styles/mobile-polish.css'
import './views/styles/relief.css'
import CloudSync from './views/components/CloudSync.jsx'
import { useLangue } from './models/langue.js'
import { guideSounds } from './models/guideSounds.js'
import './pointer.js'

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

// Variables lues au moment du build : sur Vercel, elles doivent exister AVANT le déploiement.
const MISSING_ENV = [
  ['VITE_CLERK_PUBLISHABLE_KEY', CLERK_PUBLISHABLE_KEY],
  ['VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL],
  ['VITE_SUPABASE_PUBLISHABLE_KEY', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY]
].filter(([, value]) => !value).map(([name]) => name)

// Plutôt qu'une page blanche : un message qui dit quoi configurer.
function MissingConfiguration() {
  return (
    <main role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px', fontFamily: 'Inter, system-ui, sans-serif', color: '#1B3041' }}>
      <div style={{ maxWidth: '560px', background: '#fff', border: '1px solid #e3d9c6', borderRadius: '16px', padding: '28px', boxShadow: '0 10px 30px rgba(27,48,65,.08)' }}>
        <h1 style={{ fontSize: '22px', marginBottom: '12px' }}>douzCv n’est pas encore configuré</h1>
        <p style={{ marginBottom: '12px' }}>Variables d’environnement manquantes :</p>
        <ul style={{ marginBottom: '16px', paddingLeft: '20px', fontFamily: 'ui-monospace, monospace', fontSize: '14px' }}>
          {MISSING_ENV.map((name) => <li key={name}>{name}</li>)}
        </ul>
        <p style={{ fontSize: '14px', color: '#5b6b78' }}>
          En local : fichier <code>douzcv-react/.env</code>. Sur Vercel : Settings → Environment Variables, puis Redeploy.
        </p>
      </div>
    </main>
  )
}

// Traduction française de Clerk, complétée pour les textes encore en anglais.
const PROTECT_CHECK = { loading: 'Vérification…', retryButton: 'Réessayer', restartButton: 'Recommencer', referenceLabel: 'Référence' }
const CLERK_LOCALIZATION = {
  ...frFR,
  formFieldInputPlaceholder__signUpPassword: 'Créez un mot de passe',
  signIn: { ...frFR.signIn, protectCheck: PROTECT_CHECK },
  signUp: { ...frFR.signUp, protectCheck: PROTECT_CHECK },
  // Contrôle anti-robot de Clerk (inscriptions jugées suspectes) : dire quoi faire quand il échoue.
  unstable__errors: {
    ...frFR.unstable__errors,
    protect_check_execution_failed: 'La vérification n’a pas abouti. Si un VPN est allumé, coupez-le. Vérifiez votre connexion internet, puis réessayez.',
    protect_check_timed_out: 'La vérification a pris trop de temps. Vérifiez votre connexion internet, puis réessayez.',
    protect_check_script_load_failed: 'La vérification ne s’est pas chargée. Vérifiez votre connexion internet, puis réessayez.',
    protect_check_invalid_script: 'La vérification n’a pas pu démarrer. Réessayez dans quelques minutes.',
    protect_check_invalid_sdk_url: 'La vérification n’a pas pu démarrer. Réessayez dans quelques minutes.',
    protect_check_required: 'Une vérification est nécessaire pour continuer. Réessayez.',
    protect_check_unsupported_environment: 'La vérification ne marche pas ici. Ouvrez douzCv dans Chrome ou Safari, puis réessayez.'
  }
}

// Clerk navigue avec le routeur de l'application : connexion, inscription, retour Google
// et vérification anti-robot restent dans douzCv (jamais sur la page hébergée de Clerk).
function ClerkWithRouter({ children }) {
  const navigate = useNavigate()
  const langue = useLangue()
  return (
    <ClerkProvider
      publishableKey={CLERK_PUBLISHABLE_KEY}
      localization={langue === 'en' ? undefined : CLERK_LOCALIZATION}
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

// Retour visuel à la souris : chaque bouton cliqué fait un léger « rebond » (sauf mouvements réduits).
// Pas au doigt : poser le doigt pour faire défiler animait toute la fiche touchée et saccadait la page.
const TAPPABLE = 'button:not(:disabled), a.app-btn, a.offers-link, a.mobile-tabbar-link'
if (typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') return
    const target = event.target.closest?.(TAPPABLE)
    if (!target) return
    target.classList.remove('tap-pop')
    void target.offsetWidth // relance l'animation si on retouche vite
    target.classList.add('tap-pop')
    window.setTimeout(() => target.classList.remove('tap-pop'), 380)
  }, { passive: true })
}

// Tous les boutons font le même petit « tac » (muet si le son du guide est coupé). Le micro a ses deux sons à lui.
const TOUCHES = 'button, summary, .relief, .app-btn, .mobile-tabbar-link'
document.addEventListener('click', (event) => {
  const touche = event.target.closest?.(TOUCHES)
  if (touche && !touche.matches('.tell-mic')) guideSounds.press()
}, true)

// Après une mise en ligne, un onglet resté ouvert demande des fichiers qui n'existent plus : on recharge, une fois par minute au plus.
window.addEventListener('vite:preloadError', () => {
  if (Date.now() - Number(sessionStorage.getItem('douzcv:rechargement')) < 60000) return
  sessionStorage.setItem('douzcv:rechargement', String(Date.now()))
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {MISSING_ENV.length ? <MissingConfiguration /> : (
      <BrowserRouter>
        <ClerkWithRouter>
          <CloudSync />
          <App />
        </ClerkWithRouter>
      </BrowserRouter>
    )}
  </StrictMode>,
)
