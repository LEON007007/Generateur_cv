import React, { useEffect, useRef, useState } from 'react'
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { HelpCircle, User, ArrowLeft, Menu, X, LayoutGrid, PencilLine, FileText, BriefcaseBusiness, Lock, LockOpen } from 'lucide-react'
import { useCVStore } from '../models/cvStore'
import { useSyncStatus } from '../models/syncStatusStore'
import { getCvCompleteness } from '../controllers/cvCompletenessController'
import './styles/mobile-navigation.css'
import BrandLogo from './components/BrandLogo'

import Templates from './pages/Templates'
import Editor from './pages/Editor'
import Export from './pages/Export'
import CoverLetter from './pages/CoverLetter'
import Login from './pages/Login'
import Applications from './pages/Applications'

// Cadenas de l'espace Candidatures : fermé tant que les conditions ne sont pas remplies, ouvert et vert ensuite.
const ApplicationsLockIcon = ({ locked, size }) => (
  locked
    ? <Lock size={size} aria-hidden="true" className="header-nav-lock" />
    : <LockOpen size={size} aria-hidden="true" className="header-nav-lock is-unlocked" />
)

const Navigation = () => {
  const location = useLocation()
  const selectedTemplate = useCVStore((state) => state.selectedTemplate)
  // Cadenas ouvert dès que le CV remplit toutes les conditions.
  const isApplicationsLocked = useCVStore((state) => !getCvCompleteness(state).complete)
  const isActive = (path) => location.pathname === path

  return (
    <nav className="header-nav">
      {/* 1. Bouton Retour à la Page d'accueil HTML/CSS/JS */}
      <a 
        href="/page_accueil/index.html"
          className="header-nav-link header-home-link"
        style={{ 
          color: 'var(--color-text-main)', 
          display: 'flex', 
          alignItems: 'center', 
          gap: '5px',
          fontWeight: '600'
        }}
        title="Retourner à la page d'accueil"
      >
        <ArrowLeft size={14} color="var(--color-accent-ink)" />
        <span>Accueil</span>
      </a>

      {/* 2. Modèles */}
      <Link 
        to="/modeles"
        className={`header-nav-link${(isActive('/') || isActive('/modeles') || isActive('/templates')) ? ' is-active' : ''}`}
        aria-current={(isActive('/') || isActive('/modeles') || isActive('/templates')) ? 'page' : undefined}
      >
        Modèles
      </Link>
      <Link
        to="/candidatures"
        className={`header-nav-link${isActive('/candidatures') ? ' is-active' : ''}`}
        aria-current={isActive('/candidatures') ? 'page' : undefined}
      >
        <ApplicationsLockIcon locked={isApplicationsLocked} size={13} />
        Mes candidatures
        <span className="sr-only">{isApplicationsLocked ? ' (verrouillé)' : ' (débloqué)'}</span>
      </Link>

      {/* 3. Éditeur (appears when a template is selected) */}
      {selectedTemplate && (
        <>
          <Link 
            to="/editeur" 
            className={`header-nav-link${isActive('/editeur') ? ' is-active' : ''}`}
            aria-current={isActive('/editeur') ? 'page' : undefined}
          >
            Éditeur
          </Link>
          <Link 
            to="/lettre-motivation" 
            className={`header-nav-link${isActive('/lettre-motivation') ? ' is-active' : ''}`}
            aria-current={isActive('/lettre-motivation') ? 'page' : undefined}
          >
            Lettre
          </Link>
        </>
      )}
    </nav>
  )
}

const SYNC_INDICATOR = {
  loading: { label: 'Chargement…', color: '#8a97a3' },
  pending: { label: 'Modifié', color: '#c9902b' },
  saving: { label: 'Enregistrement…', color: '#0e8fb3' },
  saved: { label: 'Enregistré', color: '#2e8b57' },
  error: { label: 'Erreur de synchro', color: '#a3333d' }
}

// Petit indicateur de synchronisation avec le compte (masqué en mode invité).
const SyncIndicator = () => {
  const { status, error } = useSyncStatus()
  const indicator = SYNC_INDICATOR[status]
  if (!indicator) return null
  return (
    <span
      role="status"
      title={status === 'error' ? error : indicator.label}
      style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}
    >
      <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '50%', background: indicator.color }} />
      <span className="sync-indicator-label">{indicator.label}</span>
    </span>
  )
}

const Header = () => {
  // Cadenas ouvert dès que le CV remplit toutes les conditions.
  const isApplicationsLocked = useCVStore((state) => !getCvCompleteness(state).complete)
  const syncStatus = useSyncStatus((state) => state.status)
  const guestUser = useCVStore((state) => state.guestUser)
  const userName = guestUser?.name || 'Invité'
  const location = useLocation()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const headerRef = useRef(null)
  const mobileMenuToggleRef = useRef(null)
  const mobileMenuPanelRef = useRef(null)
  const isActive = (path) => location.pathname === path

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined
    mobileMenuPanelRef.current?.querySelector('a')?.focus()

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false)
        mobileMenuToggleRef.current?.focus()
      }
    }
    const closeOnOutsideClick = (event) => {
      if (!headerRef.current?.contains(event.target)) setIsMobileMenuOpen(false)
    }

    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsideClick)
    }
  }, [isMobileMenuOpen])

  return (
    <header className="app-header" ref={headerRef}>
      <div className="header-left">
        {/* Logo links back to HTML/CSS/JS Landing page */}
        <a href="/page_accueil/index.html" className="header-logo" title="Retourner à l'accueil" aria-label="douzCv, accueil">
          <BrandLogo size={38} />
        </a>
        <Navigation />
        <button
          type="button"
          ref={mobileMenuToggleRef}
          className="mobile-nav-toggle"
          aria-label={isMobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-app-menu"
          onClick={() => setIsMobileMenuOpen((open) => !open)}
        >
          {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {isMobileMenuOpen && (
        <nav className="mobile-app-menu" id="mobile-app-menu" ref={mobileMenuPanelRef} aria-label="Navigation principale mobile">
          <Link to="/modeles" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/modeles') || isActive('/templates') ? 'is-active' : ''}>
            <LayoutGrid size={18} aria-hidden="true" />
            <span>Modèles</span>
          </Link>
          <Link to="/candidatures" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/candidatures') ? 'is-active' : ''}>
            <BriefcaseBusiness size={18} aria-hidden="true" />
            <span>Mes candidatures</span>
            <ApplicationsLockIcon locked={isApplicationsLocked} size={15} />
            <span className="sr-only">{isApplicationsLocked ? ' (verrouillé)' : ' (débloqué)'}</span>
          </Link>
          <Link to="/editeur" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/editeur') ? 'is-active' : ''}>
            <PencilLine size={18} aria-hidden="true" />
            <span>Éditeur</span>
          </Link>
          <Link to="/lettre-motivation" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/lettre-motivation') ? 'is-active' : ''}>
            <FileText size={18} aria-hidden="true" />
            <span>Lettre de motivation</span>
          </Link>
        </nav>
      )}
      <div className="flex items-center gap-2 sm:gap-3">
        <button 
          title="Aide"
          style={{ color: 'var(--color-text-main)', padding: '6px', borderRadius: '50%', display: 'flex', alignItems: 'center' }}
        >
          <HelpCircle size={20} />
        </button>

        <SyncIndicator />

        {/* User Guest Account Badge with Name */}
        <Link
          to="/connexion"
          className="user-account-badge"
          title={syncStatus === 'signed-out' ? 'Se connecter' : 'Mon compte'}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '4px 12px 4px 5px',
            borderRadius: '999px',
            background: 'rgba(27, 48, 65, 0.05)',
            border: '1px solid rgba(27, 48, 65, 0.12)',
            color: 'var(--color-text-main)',
            fontSize: '13px',
            fontWeight: '700',
            textDecoration: 'none',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: 'var(--color-coral)',
            color: '#0B1320',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0
          }}>
            {guestUser?.avatar ? (
              <img src={guestUser.avatar} alt={userName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <User size={15} />
            )}
          </div>
          <span style={{ maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {userName}
          </span>
        </Link>
      </div>
    </header>
  )
}

const HomeRedirect = () => {
  React.useEffect(() => {
    window.location.replace('/page_accueil/index.html')
  }, [])
  return null
}

const gateStyle = { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '40px 20px', textAlign: 'center', color: 'var(--color-text-main)' }

// Pages réservées aux utilisateurs connectés, affichées une fois leurs données chargées.
const RequireAccount = ({ children }) => {
  const { isLoaded, isSignedIn } = useAuth()
  const location = useLocation()
  const { hydrated, status, error, retry } = useSyncStatus()

  if (!isLoaded) return <div style={gateStyle} role="status">Chargement…</div>
  if (!isSignedIn) return <Navigate to="/connexion" replace state={{ from: location.pathname }} />
  if (!hydrated && status === 'error') {
    return (
      <div style={gateStyle} role="alert">
        <p style={{ fontWeight: 700 }}>Impossible de charger vos données.</p>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: '480px' }}>{error}</p>
        <button type="button" className="login-secondary-btn" style={{ width: 'auto' }} onClick={retry}>Réessayer</button>
      </div>
    )
  }
  if (!hydrated) return <div style={gateStyle} role="status">Chargement de vos données…</div>
  return children
}

const AppContent = () => {
  const location = useLocation()
  // Les étapes Clerk (retour Google, vérifications…) sont des sous-chemins : /connexion/…, /inscription/…
  const isAuthPage = /^\/(connexion|inscription|login)(\/|$)/.test(location.pathname)
  const protect = (element) => <RequireAccount>{element}</RequireAccount>

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {!isAuthPage && <Header />}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/accueil" element={<HomeRedirect />} />
          <Route path="/modeles" element={protect(<Templates />)} />
          <Route path="/candidatures" element={protect(<Applications />)} />
          <Route path="/templates" element={protect(<Templates />)} />
          <Route path="/editeur" element={protect(<Editor />)} />
          <Route path="/exporter" element={protect(<Export />)} />
          <Route path="/lettre-motivation" element={protect(<CoverLetter />)} />
          <Route path="/connexion/*" element={<Login mode="sign-in" />} />
          <Route path="/inscription/*" element={<Login mode="sign-up" />} />
          <Route path="/login" element={<Navigate to="/connexion" replace />} />
        </Routes>
      </main>
    </div>
  )
}

// Le routeur (BrowserRouter) est fourni par main.jsx, autour de Clerk.
export default function App() {
  return <AppContent />
}
