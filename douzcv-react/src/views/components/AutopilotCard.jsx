import React from 'react'
import { ArrowRight, PenLine } from 'lucide-react'
import '../styles/morning.css'

const STEPS = [
  { time: '7 h', text: '14 sites lus, rapport dans votre boîte' },
  { time: '8 h 10', text: 'premier e-mail au recruteur, CV joint' },
  { time: '18 h 10', text: 'dernier envoi de la journée' }
]

const ENABLED_TEXT = {
  live: (max) => `Jusqu’à ${max} candidature${max > 1 ? 's' : ''} par jour, si vous ouvrez douzCv au moins une fois toutes les 48 h.`,
  test: () => 'Les e-mails d’essai arrivent chez vous, pas chez les recruteurs.',
  off: () => 'Vous recevez le rapport ; l’envoi aux recruteurs n’est pas encore activé.'
}

const stateOf = (settings) => {
  if (!settings) return null
  if (!settings.enabled) return { label: 'À programmer' }
  if (settings.apply_mode === 'live') return { label: 'Envois activés', isOn: true }
  return { label: settings.apply_mode === 'test' ? 'Mode essai' : 'Rapport seul', isOn: true }
}

/** En tête de l'espace Candidatures : l'envoi automatique, puis l'envoi direct. `settings` : null pendant le chargement. */
export default function AutopilotCard({ settings, onOpen, onDirect }) {
  const state = stateOf(settings)
  return (
    <section className="autopilot" aria-labelledby="autopilot-title">
      <div className="autopilot-main">
        {state && <p className={`autopilot-state${state.isOn ? ' is-on' : ''}`}>{state.label}</p>}
        <h2 id="autopilot-title">douzCv postule pour vous, chaque jour</h2>
        <p className="autopilot-text">
          {settings?.enabled
            ? `Offres suivies : ${settings.city || settings.country}${settings.remote ? ' et télétravail' : ''}. ${ENABLED_TEXT[settings.apply_mode](settings.apply_max)}`
            : 'Vous choisissez le CV, le pays et le nombre d’envois. Vous arrêtez quand vous voulez.'}
        </p>
        <div className="autopilot-actions">
          <button type="button" className="app-btn app-btn--yellow" onClick={onOpen}>
            {settings?.enabled ? 'Régler mes envois' : 'Programmer mes envois'} <ArrowRight size={17} aria-hidden="true" />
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
