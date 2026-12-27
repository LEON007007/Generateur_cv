import React, { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { AlarmClock, CheckCircle2, Eye, Loader2, Mail, Power } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { listMorningReports, previewMorningReport, saveMorningSettings } from '../../controllers/matinController'
import { listSavedCvs } from '../../controllers/savedCvController'
import GmailConnectDialog from './GmailConnectDialog'
import '../styles/morning.css'

// Mêmes noms de pays que dans les offres lues par le serveur.
const COUNTRIES = ['Cameroun', 'Gabon', 'Congo', 'RD Congo', 'Tchad', 'Côte d\'Ivoire', 'Nigeria', 'Ghana']
const dayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Texte du rapport : les adresses web deviennent des liens. */
function ReportText({ text }) {
  return (
    <p className="morning-text">
      {text.split(/(https?:\/\/\S+)/).map((part, index) => (
        index % 2 ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part
      ))}
    </p>
  )
}

/** Onglet « Chaque matin » : activer, régler et relire le rapport de 7 h. */
export default function MorningReport({ settings, defaultCvId, onChange }) {
  const { user } = useUser()
  const gmail = getGmailStatus(user)
  const [form, setForm] = useState({ ...settings, cv_id: settings.cv_id || defaultCvId || '' })
  const [cvs, setCvs] = useState([])
  const [reports, setReports] = useState([])
  const [example, setExample] = useState(null)
  const [busy, setBusy] = useState('') // '' | 'save' | 'example'
  const [message, setMessage] = useState(null) // { error?: boolean, text }
  const [isConnectOpen, setIsConnectOpen] = useState(false)

  useEffect(() => {
    listSavedCvs().then(setCvs, (error) => setMessage({ error: true, text: error.message }))
    listMorningReports().then(setReports, (error) => setMessage({ error: true, text: error.message }))
  }, [])

  const set = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((current) => ({ ...current, [field]: value }))
  }

  const run = async (name, action) => {
    setBusy(name)
    setMessage(null)
    try {
      await action()
    } catch (error) {
      setMessage({ error: true, text: error.message })
    } finally {
      setBusy('')
    }
  }

  const save = async (enabled) => {
    const saved = await saveMorningSettings(user.id, { enabled, cv_id: form.cv_id || null, country: form.country, city: form.city.trim(), remote: form.remote })
    onChange(saved)
  }
  const submit = (event) => {
    event.preventDefault()
    const wasEnabled = settings.enabled
    run('save', async () => {
      await save(true)
      setMessage({ text: wasEnabled ? 'Réglages enregistrés.' : 'C’est activé : premier rapport au prochain passage de 7 h.' })
    })
  }
  const stop = () => run('save', async () => { await save(false); setMessage({ text: 'C’est arrêté : vous ne recevrez plus de rapport.' }) })
  const showExample = () => run('example', async () => { await save(settings.enabled); setExample(await previewMorningReport()) })

  return (
    <section className="morning" aria-labelledby="morning-title">
      <form className="morning-card" onSubmit={submit}>
        <header className="morning-head">
          <span className="morning-icon" aria-hidden="true"><AlarmClock size={24} /></span>
          <div>
            <h2 id="morning-title">Vos offres, chaque matin à 7&nbsp;h</h2>
            <p>douzCv lit les sites d’emploi, garde les nouvelles offres proches de votre CV et vous envoie un rapport. Même quand il n’y a rien.</p>
          </div>
          <span className={`morning-state${settings.enabled ? ' is-on' : ''}`}>{settings.enabled ? 'Activé' : 'Arrêté'}</span>
        </header>

        <div className="morning-fields">
          <label>
            <span>CV à comparer aux offres</span>
            <select className="input-field" value={form.cv_id} onChange={set('cv_id')} required>
              <option value="">Choisir un CV</option>
              {cvs.map((cv) => <option key={cv.id} value={cv.id}>{cv.title}</option>)}
            </select>
          </label>
          <label>
            <span>Pays</span>
            <select className="input-field" value={form.country} onChange={set('country')}>
              {COUNTRIES.map((country) => <option key={country}>{country}</option>)}
            </select>
          </label>
          <label>
            <span>Ville (vide : tout le pays)</span>
            <input className="input-field" value={form.city} onChange={set('city')} maxLength={60} placeholder="Douala" autoComplete="address-level2" />
          </label>
        </div>
        <label className="morning-check">
          <input type="checkbox" checked={form.remote} onChange={set('remote')} />
          <span>Ajouter les offres en télétravail</span>
        </label>

        {gmail.connected ? (
          <p className="morning-mail is-ok"><CheckCircle2 size={16} aria-hidden="true" /> <span>Le rapport arrivera à <strong>{gmail.email}</strong> et dans la cloche.</span></p>
        ) : (
          <p className="morning-mail">
            <Mail size={16} aria-hidden="true" /> <span>Gmail n’est pas connecté : le rapport arrivera seulement dans la cloche.</span>
            <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => setIsConnectOpen(true)}>Connecter Gmail</button>
          </p>
        )}

        <div className="morning-actions">
          <button type="submit" className="app-btn app-btn--yellow" disabled={Boolean(busy)}>
            {busy === 'save' && <Loader2 size={16} className="spin-animate" aria-hidden="true" />}
            {settings.enabled ? 'Enregistrer' : 'Activer le rapport de 7 h'}
          </button>
          <button type="button" className="app-btn app-btn--ghost" onClick={showExample} disabled={Boolean(busy) || !form.cv_id}>
            {busy === 'example' ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            {busy === 'example' ? 'Lecture des sites (environ 30 s)…' : 'Voir un exemple maintenant'}
          </button>
          {settings.enabled && (
            <button type="button" className="app-btn app-btn--ghost" onClick={stop} disabled={Boolean(busy)}><Power size={16} aria-hidden="true" /> Arrêter</button>
          )}
        </div>
        <p className="morning-note">7 h au Cameroun, au Gabon, au Congo et au Tchad ; 6 h en Côte d’Ivoire. Aucune candidature n’est envoyée à votre place.</p>
        <p className={`morning-message${message?.error ? ' is-error' : ''}`} role="status">{message?.text}</p>
      </form>

      {example && (
        <article className="morning-card morning-example">
          <h3>Exemple, non envoyé : {example.title}</h3>
          <ReportText text={example.body} />
        </article>
      )}

      <div className="morning-card">
        <h3>Vos derniers rapports</h3>
        {reports.length ? reports.map((report) => (
          <details key={report.id} className="morning-report">
            <summary><time dateTime={report.day}>{dayFormat.format(new Date(report.day))}</time> <span>{report.title}</span></summary>
            <ReportText text={report.body} />
          </details>
        )) : <p className="morning-note">Pas encore de rapport. Le premier apparaîtra ici.</p>}
      </div>

      {isConnectOpen && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setIsConnectOpen(false)} />}
    </section>
  )
}
