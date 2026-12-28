import React from 'react'
import { ArrowRight, PenLine } from 'lucide-react'
import '../styles/morning.css'

const STEPS = [
  { time: '7 h', text: 'vos offres du jour arrivent dans votre boîte' },
  { time: '8 h 10', text: 'votre première candidature part, CV joint' },
  { time: '18 h 10', text: 'la dernière part, et la journée est finie' }
]

const ENABLED_TEXT = {
  live: (max) => `Jusqu’à ${max} candidature${max > 1 ? 's' : ''} par jour. Ouvrez douzCv au moins une fois tous les deux jours, sinon tout s’arrête.`,
  test: () => 'C’est un essai : les messages arrivent chez vous, aucun recruteur ne les voit.',
  off: () => 'Vous recevez les offres chaque matin, et c’est vous qui postulez.'
}

const stateOf = (settings) => {
  if (!settings) return null
  if (!settings.enabled) return { label: 'Pas encore activé' }
  if (settings.apply_mode === 'live') return { label: 'Envois activés', isOn: true }
  return { label: settings.apply_mode === 'test' ? 'Mode essai' : 'Offres seulement', isOn: true }
}

/** En tête de l'espace Candidatures : l'envoi automatique, puis l'envoi direct. `settings` : null pendant le chargement. */
export default function AutopilotCard({ settings, onOpen, onDirect }) {
  const state = stateOf(settings)
  return (
    <section className="autopilot" aria-labelledby="autopilot-title">
      <div className="autopilot-main">
        {state && <p className={`autopilot-state${state.isOn ? ' is-on' : ''}`}>{state.label}</p>}
        <h2 id="autopilot-title">Vivez votre journée. douzCv postule pour vous.</h2>
        <p className="autopilot-text">
          {settings?.enabled
            ? `Nous cherchons pour vous : ${settings.city || settings.country}${settings.remote ? ' et télétravail' : ''}. ${ENABLED_TEXT[settings.apply_mode](settings.apply_max)}`
            : 'Dites-nous quel CV envoyer et où chercher. Nous nous occupons du reste, et vous arrêtez quand vous voulez.'}
        </p>
        <div className="autopilot-actions">
          <button type="button" className="app-btn app-btn--yellow" onClick={onOpen}>
            {settings?.enabled ? 'Régler mes envois' : 'Commencer'} <ArrowRight size={17} aria-hidden="true" />
          </button>
          <button type="button" className="app-btn app-btn--ghost" onClick={onDirect}><PenLine size={16} aria-hidden="true" /> Écrire à une entreprise</button>
        </div>
      </div>
      <ol className="autopilot-steps">
        {STEPS.map(({ time, text }) => <li key={time}><strong>{time}</strong><span>{text}</span></li>)}
      </ol>
    </section>
  )
}
