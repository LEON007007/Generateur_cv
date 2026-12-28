import React from 'react'
import { ArrowRight, PenLine } from 'lucide-react'
import '../styles/morning.css'

const ENABLED_TEXT = {
  live: (max) => `Jusqu’à ${max} candidature${max > 1 ? 's' : ''} par jour, envoyée${max > 1 ? 's' : ''} pour vous.`,
  test: () => 'Les messages arrivent chez vous : aucun recruteur ne les voit.',
  off: () => 'Vous recevez vos offres chaque matin, et c’est vous qui postulez.'
}

/** En tête de l'espace Candidatures : l'envoi automatique, puis l'envoi direct. `settings` : null pendant le chargement. */
export default function AutopilotCard({ settings, onOpen, onDirect }) {
  const isOn = Boolean(settings?.enabled)
  return (
    <section className="autopilot" aria-labelledby="autopilot-title">
      <div>
        <h2 id="autopilot-title">{isOn ? <>Envoi automatique <span className={`autopilot-on${settings.apply_mode === 'test' ? ' is-trial' : ''}`}>{settings.apply_mode === 'test' ? 'à l’essai' : 'activé'}</span></> : 'Vivez votre journée. douzCv postule pour vous.'}</h2>
        <p>{isOn ? ENABLED_TEXT[settings.apply_mode](settings.apply_max) : 'Dites-nous quel CV envoyer et où chercher. Vous arrêtez quand vous voulez.'}</p>
      </div>
      <div className="autopilot-actions">
        <button type="button" className="app-btn app-btn--yellow" onClick={onOpen}>{isOn ? 'Ouvrir' : 'Commencer'} <ArrowRight size={18} aria-hidden="true" /></button>
        <button type="button" className="app-btn app-btn--primary" onClick={onDirect}><PenLine size={18} aria-hidden="true" /> Écrire à une entreprise</button>
      </div>
    </section>
  )
}
