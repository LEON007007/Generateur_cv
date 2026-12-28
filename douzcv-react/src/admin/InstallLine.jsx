import React, { useSyncExternalStore } from 'react'
import { Download } from 'lucide-react'

// Le navigateur annonce l'installation possible peu après le chargement : on l'écoute dès l'import.
let promptEvent = null
const listeners = new Set()
const update = (event) => { promptEvent = event; listeners.forEach((listener) => listener()) }
window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); update(event) })
window.addEventListener('appinstalled', () => update(null))
const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener) }

const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Propose d'installer l'administration. Rien si c'est déjà fait ou impossible. */
export default function InstallLine() {
  const event = useSyncExternalStore(subscribe, () => promptEvent)
  if (navigator.standalone || (!event && !isIos)) return null
  return (
    <div className="adm-push-line">
      <Download size={18} aria-hidden="true" />
      <span>{event ? 'L’administration s’installe comme une application.' : 'Pour installer l’administration : touchez Partager, puis « Sur l’écran d’accueil ».'}</span>
      {event && <button type="button" className="app-btn app-btn--primary app-btn--sm adm-push-act" onClick={() => { event.prompt(); update(null) }}>Installer</button>}
    </div>
  )
}
