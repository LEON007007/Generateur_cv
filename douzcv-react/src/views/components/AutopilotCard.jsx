import React from 'react'
import { ArrowRight, PenLine } from 'lucide-react'
import '../styles/morning.css'

const ENABLED_TEXT = {
  live: (max) => (max > 1 ? `douzCv écrit pour vous à ${max} recruteurs par jour au maximum.` : 'douzCv écrit pour vous à un recruteur par jour au maximum.'),
  test: () => 'C’est un essai : les messages arrivent chez vous, pas chez les recruteurs.',
  off: () => 'Vos offres arrivent chaque matin à 7 h. C’est vous qui postulez.'
}

/** En tête de l'espace Candidatures : l'envoi automatique, puis l'envoi direct. `settings` : null pendant le chargement. */
export default function AutopilotCard({ settings, onOpen, onDirect }) {
  const isOn = Boolean(settings?.enabled)
  return (
    <section className="autopilot" aria-labelledby="autopilot-title">
      <div>
        <h2 id="autopilot-title">{isOn ? <>Envoi automatique <span className={`autopilot-on${settings.apply_mode === 'test' ? ' is-trial' : ''}`}>{settings.apply_mode === 'test' ? 'essai en cours' : 'déjà en cours'}</span></> : 'Vivez votre journée. douzCv postule pour vous.'}</h2>
        <p>{isOn ? ENABLED_TEXT[settings.apply_mode](settings.apply_max) : 'Dites-nous quel CV envoyer et où chercher. Vous arrêtez quand vous voulez.'}</p>
      </div>
      <div className="autopilot-actions">
        <button type="button" className="app-btn app-btn--yellow" onClick={onOpen}>{isOn ? 'Voir ou modifier' : 'Commencer'} <ArrowRight size={18} aria-hidden="true" /></button>
        <button type="button" className="app-btn app-btn--primary" onClick={onDirect}><PenLine size={18} aria-hidden="true" /> Écrire à une entreprise</button>
      </div>
    </section>
  )
}
