import React, { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { SignIn, useAuth, useClerk, useUser } from '@clerk/react'
import { BriefcaseBusiness, ExternalLink, Flag, LayoutDashboard, LayoutTemplate, LogOut, Menu, MessageSquare, Send, Users as UsersIcon, X } from 'lucide-react'
import BrandLogo from '../views/components/BrandLogo'
import { getAdminData } from '../controllers/adminController'
import { keepGoogleGrantOnSignIn } from '../models/googleGrant'
import { ErrorBox, Loading, SITE_URL } from './shared'
import Overview from './Overview'
import Users from './Users'
import UserDetail from './UserDetail'
import Templates from './Templates'
import Applications from './Applications'
import Offers from './Offers'
import Messages from './Messages'
import Reports from './Reports'

const NAV = [
  { to: '/', label: 'Vue d’ensemble', icon: LayoutDashboard, end: true },
  { to: '/utilisateurs', label: 'Utilisateurs', icon: UsersIcon },
  { to: '/modeles', label: 'Modèles de CV', icon: LayoutTemplate },
  { to: '/candidatures', label: 'Candidatures', icon: Send },
  { to: '/offres', label: 'Offres d’emploi', icon: BriefcaseBusiness },
  { to: '/messages', label: 'Messages', icon: MessageSquare },
  { to: '/signalements', label: 'Signalements', icon: Flag }
]

function Shell() {
  const { user } = useUser()
  const { signOut } = useClerk()
  // Sur téléphone : le menu s'ouvre depuis la barre du haut, et se referme quand on choisit une rubrique, à côté, ou avec Échap.
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  useEffect(() => {
    if (!isMenuOpen) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      setIsMenuOpen(false)
      document.querySelector('.adm-menu-btn').focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isMenuOpen])
  return (
    <div className="adm">
      <aside className="adm-side">
        <a href="#/" className="adm-brand" aria-label="Administration douzCv, vue d’ensemble"><BrandLogo size={34} variant="dark" /></a>
        <button type="button" className="adm-menu-btn" aria-expanded={isMenuOpen} aria-controls="adm-menu" onClick={() => setIsMenuOpen(!isMenuOpen)}>
          {isMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />} Menu
        </button>
        {isMenuOpen && <div className="adm-menu-veil" onClick={() => setIsMenuOpen(false)} />}
        <div id="adm-menu" className={`adm-menu${isMenuOpen ? ' is-open' : ''}`}>
          <nav className="adm-nav" aria-label="Rubriques">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} onClick={() => { setIsMenuOpen(false); window.scrollTo(0, 0) }} className={({ isActive }) => `adm-nav-link${isActive ? ' is-active' : ''}`}>
                <Icon size={18} aria-hidden="true" /><span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="adm-side-foot">
            <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className="adm-side-link"><ExternalLink size={15} aria-hidden="true" /> Ouvrir le site</a>
            <button type="button" className="adm-side-link" onClick={() => signOut()}><LogOut size={15} aria-hidden="true" /> Se déconnecter</button>
            {user && <p className="adm-side-user">{user.primaryEmailAddress?.emailAddress}</p>}
          </div>
        </div>
      </aside>
      <main className="adm-main">
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/utilisateurs" element={<Users />} />
          <Route path="/utilisateurs/:id" element={<UserDetail />} />
          <Route path="/modeles" element={<Templates />} />
          <Route path="/candidatures" element={<Applications />} />
          <Route path="/offres" element={<Offers />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/signalements" element={<Reports />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

// Le serveur confirme le rôle avant d'afficher le tableau de bord (il revérifie à chaque appel).
function AdminGate() {
  const { signOut } = useClerk()
  const [state, setState] = useState({ checking: true, error: '', forbidden: false })
  useEffect(() => {
    getAdminData('templates')
      .then(() => setState({ checking: false, error: '', forbidden: false }))
      .catch((error) => setState({ checking: false, error: error.message, forbidden: error.status === 403 }))
  }, [])
  if (state.checking) return <div className="adm-center"><Loading /></div>
  if (state.forbidden) {
    return (
      <div className="adm-center">
        <div className="adm-gate">
          <BrandLogo size={34} />
          <h1 className="adm-title">Accès réservé</h1>
          <p className="adm-lede">Ce compte n’est pas administrateur de douzCv.</p>
          <button type="button" className="app-btn app-btn--primary" onClick={() => signOut()}>Changer de compte</button>
        </div>
      </div>
    )
  }
  if (state.error) return <div className="adm-center"><ErrorBox error={state.error} onRetry={() => window.location.reload()} /></div>
  return <Shell />
}

export default function AdminApp() {
  const { isLoaded, isSignedIn } = useAuth()
  useEffect(() => { if (isLoaded) keepGoogleGrantOnSignIn(window.Clerk) }, [isLoaded])
  if (!isLoaded) return <div className="adm-center"><Loading /></div>
  if (!isSignedIn) {
    return (
      <div className="adm-center">
        <div className="adm-gate">
          <BrandLogo size={34} />
          <h1 className="adm-title">Administration</h1>
          <SignIn routing="virtual" />
        </div>
      </div>
    )
  }
  return <AdminGate />
}
