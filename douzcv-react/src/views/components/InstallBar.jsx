import React, { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Download, Share, X } from 'lucide-react'
import { installApp, isIos, useInstallState } from '../../models/install'
import '../styles/install.css'

/** Barre « Installez douzCv », en haut de chaque écran tant que l'application n'est pas installée. Fermée, elle revient à l'écran suivant. */
export default function InstallBar() {
  const { pathname } = useLocation()
  const state = useInstallState()
  const [closed, setClosed] = useState(false)
  useEffect(() => setClosed(false), [pathname])
  // Dans Paramètres, la rubrique « Installer l'application » dit déjà tout.
  if (closed || pathname === '/parametres' || (state !== 'ready' && state !== 'gesture')) return null
  return (
    <aside className="install-bar" aria-label="Installer l’application douzCv">
      <img src="/icons/icon-192.png" alt="" width="40" height="40" />
      <p>
        <strong>Installez douzCv</strong>
        {state === 'ready' ? <span>Gratuit, en un geste.</span>
          : isIos() ? <span>Touchez <Share size={15} role="img" aria-label="Partager" />, puis « Sur l’écran d’accueil ».</span>
            : <span>Menu ⋮ du navigateur, puis « Installer ».</span>}
      </p>
      {state === 'ready' && (
        <button type="button" className="app-btn relief relief--yellow" onClick={() => installApp()}>
          <Download size={16} aria-hidden="true" /> Installer
        </button>
      )}
      <button type="button" className="install-bar-close" onClick={() => setClosed(true)} aria-label="Fermer pour cet écran"><X size={18} aria-hidden="true" /></button>
    </aside>
  )
}
