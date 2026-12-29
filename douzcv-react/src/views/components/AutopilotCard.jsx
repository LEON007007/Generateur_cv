import React, { useState } from 'react'
import { ArrowRight, CheckCircle2, PenLine } from 'lucide-react'
import RunningAutomation from './RunningAutomation'
import '../styles/morning.css'

/** En tête de l'espace Candidatures : l'automatisation qui tourne ou l'invitation à la lancer, puis l'envoi direct. `settings` : null pendant le chargement. `cv` et `blocked` : voir RunningAutomation. */
export default function AutopilotCard({ settings, cv, blocked, onChange, onOpen, onEdit, onDirect }) {
  const [isStopped, setIsStopped] = useState(false)
  const direct = <button type="button" className="app-btn app-btn--primary" onClick={onDirect}><PenLine size={18} aria-hidden="true" /> Écrire à une entreprise</button>
  if (settings?.enabled) return <RunningAutomation settings={settings} cv={cv} blocked={blocked} onChange={onChange} onStopped={() => setIsStopped(true)} onEdit={onEdit} onOpen={onOpen} actions={direct} />
  return (
    <section className="autopilot" aria-labelledby="autopilot-title">
      <div>
        {isStopped && <p className="morning-flash" role="status"><CheckCircle2 size={18} aria-hidden="true" /> <span>C’est arrêté. douzCv n’envoie plus rien.</span></p>}
        <h2 id="autopilot-title">Vivez votre journée. douzCv postule pour vous.</h2>
        <p>Dites-nous quel CV envoyer et où chercher. Vous arrêtez quand vous voulez.</p>
      </div>
      <div className="autopilot-actions">
        <button type="button" className="app-btn app-btn--yellow" onClick={onOpen}>{isStopped ? 'Relancer' : 'Commencer'} <ArrowRight size={18} aria-hidden="true" /></button>
        {direct}
      </div>
    </section>
  )
}
