import React, { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { CheckCircle2, Eye, Loader2, Lock, Mail, Power, RefreshCw, Send } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { uploadAutoCv } from '../../controllers/autoCvController'
import { listAutoSends, listMorningReports, previewMorningReport, removeQueuedSend, saveMorningSettings, sendTrialEmail } from '../../controllers/matinController'
import { listSavedCvs } from '../../controllers/savedCvController'
import AutoSends from './AutoSends'
import GmailConnectDialog from './GmailConnectDialog'
import MorningReportCard from './MorningReportCard'
import '../styles/morning.css'

// Mêmes noms de pays que dans les offres lues par le serveur.
const COUNTRIES = ['Cameroun', 'Gabon', 'Congo', 'RD Congo', 'Tchad', 'Côte d\'Ivoire', 'Nigeria', 'Ghana']
const APPLY_MODES = [
  { value: 'off', label: 'Non, seulement le rapport', help: 'Vous postulez vous-même.' },
  { value: 'test', label: 'Essai, pour voir d’abord', help: 'Tout est pareil, sauf l’adresse : les e-mails arrivent chez vous. Aucun recruteur ne reçoit rien.' },
  { value: 'live', label: 'Oui, postuler à ma place', help: 'Les mêmes e-mails partent aux recruteurs, sans vous redemander.' }
]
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

/** Onglet « Envoi automatique » : activer, régler et relire le rapport de 7 h. */
export default function MorningReport({ settings, defaultCvId, onChange }) {
  const { user } = useUser()
  const gmail = getGmailStatus(user)
  const [form, setForm] = useState({ ...settings, cv_id: settings.cv_id || defaultCvId || '' })
  const [cvs, setCvs] = useState([])
  const [reports, setReports] = useState([])
  const [sends, setSends] = useState([])
  const [consent, setConsent] = useState(Boolean(settings.consent_at) && settings.apply_mode === 'live')
  const [example, setExample] = useState(null)
  const [busy, setBusy] = useState('') // '' | 'save' | 'example' | 'trial'
  const [message, setMessage] = useState(null) // { error?: boolean, text }
  const [isConnectOpen, setIsConnectOpen] = useState(false)

  useEffect(() => {
    listSavedCvs().then(setCvs, (error) => setMessage({ error: true, text: error.message }))
    listAutoSends().then(setSends, (error) => setMessage({ error: true, text: error.message }))
    listMorningReports().then(setReports, (error) => setMessage({ error: true, text: error.message }))
  }, [])

  // Envoi réel : seulement après avoir reçu un premier e-mail d'essai, pour savoir ce que verront les recruteurs.
  const isLiveReady = settings.apply_mode === 'live' || sends.some((send) => send.mode === 'test' && send.status === 'sent')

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
    const applies = form.apply_mode !== 'off'
    if (form.apply_mode === 'live' && !consent) throw new Error('Cochez la case d’accord pour laisser douzCv postuler à votre place.')
    onChange(await saveMorningSettings(user.id, {
      enabled, cv_id: form.cv_id || null, country: form.country, city: form.city.trim(), remote: form.remote,
      apply_mode: form.apply_mode, apply_max: Number(form.apply_max),
      consent_at: form.apply_mode === 'live' ? settings.consent_at || new Date().toISOString() : null,
      // Reprend après une pause : visite signalée, refus de Gmail oubliés, PDF à jour.
      ...(applies && { apply_failures: 0, last_seen_at: new Date().toISOString(), pdf_for: await uploadAutoCv(user.id, form.cv_id) })
    }))
  }
  const submit = (event) => {
    event.preventDefault()
    const wasEnabled = settings.enabled
    run('save', async () => {
      await save(true)
      setMessage({ text: wasEnabled ? 'Réglages enregistrés. Ils comptent dès le prochain passage de 7 h.' : 'C’est activé : premier rapport au prochain passage de 7 h.' })
    })
  }
  const stop = () => run('save', async () => {
    onChange(await saveMorningSettings(user.id, { enabled: false }))
    setMessage({ text: 'C’est arrêté : plus de rapport, plus de candidature automatique.' })
  })
  const removeSend = (id) => run('save', async () => { await removeQueuedSend(id); setSends(await listAutoSends()) })
  const sendTrial = () => run('trial', async () => {
    await save(settings.enabled)
    const { title, sample } = await sendTrialEmail()
    setSends(await listAutoSends())
    setMessage({ text: `C’est parti : ouvrez votre boîte ${gmail.email}. ${sample ? 'Aucune offre ne convenait aujourd’hui : l’e-mail répond à une annonce inventée.' : `Il répond à l’offre « ${title} ».`} L’envoi réel est maintenant débloqué.` })
  })
  const showExample = () => run('example', async () => {
    // Un exemple ne doit jamais activer l'envoi réel : ce choix passe par « Enregistrer ».
    if (form.apply_mode === 'live' && settings.apply_mode !== 'live') throw new Error('Enregistrez d’abord ce choix, ou essayez l’exemple en mode « Essai ».')
    await save(settings.enabled)
    setExample(await previewMorningReport())
  })

  return (
    <section className="morning" aria-labelledby="morning-title">
      <form className="morning-card" onSubmit={submit}>
        <header className="morning-head">
          <span className="morning-icon" aria-hidden="true"><Send size={24} /></span>
          <div>
            <h2 id="morning-title">Envoi automatique</h2>
            <p>Chaque matin à 7&nbsp;h, douzCv lit 14 sites d’emploi, garde les offres proches de votre CV et vous envoie un rapport. Si vous le voulez, il postule aussi à votre place.</p>
          </div>
          <span className={`morning-state${settings.enabled ? ' is-on' : ''}`}>{settings.enabled ? 'Activé' : 'Arrêté'}</span>
        </header>

        {gmail.connected ? (
          <p className="morning-mail is-ok"><CheckCircle2 size={16} aria-hidden="true" /> <span>Le rapport arrivera à <strong>{gmail.email}</strong> et dans la cloche.</span></p>
        ) : (
          <p className="morning-mail">
            <Mail size={16} aria-hidden="true" /> <span>Gmail n’est pas connecté : le rapport arrivera seulement dans la cloche, et douzCv ne peut pas postuler pour vous.</span>
            <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => setIsConnectOpen(true)}>Connecter Gmail</button>
          </p>
        )}

        <fieldset className="morning-apply">
          <legend>Postuler à votre place ?</legend>
          {APPLY_MODES.map(({ value, label, help }) => (
            <label key={value} className={`morning-mode${form.apply_mode === value ? ' is-active' : ''}`}>
              <input type="radio" name="apply_mode" value={value} checked={form.apply_mode === value} onChange={set('apply_mode')} disabled={(value !== 'off' && !gmail.connected) || (value === 'live' && !isLiveReady)} />
              <span><strong>{label}</strong><small>{help}</small>{value === 'live' && !isLiveReady && <small className="morning-lock"><Lock size={13} aria-hidden="true" /> Envoyez-vous d’abord un e-mail d’essai, pour voir ce que lira le recruteur.</small>}</span>
            </label>
          ))}
        </fieldset>
        {form.apply_mode !== 'off' && (
          <div className="morning-apply-more">
            <ol className="morning-path">
              <li><strong>7&nbsp;h</strong><span>douzCv choisit les offres très proches de votre CV (75/100 ou plus) qui donnent l’adresse du recruteur.</span></li>
              <li><strong>8&nbsp;h&nbsp;10</strong><span>L’IA écrit un message pour la première entreprise et joint votre CV.</span></li>
              <li><strong>{form.apply_mode === 'live' ? 'Départ' : 'Essai'}</strong><span>{form.apply_mode === 'live' ? 'L’e-mail part de votre Gmail vers le recruteur.' : 'L’e-mail part de votre Gmail vers votre propre boîte, pour que vous le lisiez.'}</span></li>
              <li><strong>Ensuite</strong><span>Un e-mail par heure au plus, jusqu’à 18&nbsp;h&nbsp;10. Jamais deux fois la même offre.</span></li>
            </ol>
            {form.apply_mode === 'test' && (
              <div className="morning-trial">
                <p>Pas envie d’attendre demain ? Recevez tout de suite un vrai exemple dans votre boîte.</p>
                <button type="button" className="app-btn app-btn--primary" onClick={sendTrial} disabled={Boolean(busy) || !form.cv_id}>
                  {busy === 'trial' ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                  {busy === 'trial' ? 'Écriture et envoi (environ 1 min)…' : 'M’envoyer un e-mail d’essai maintenant'}
                </button>
              </div>
            )}
            <label className="morning-max">
              <span>Au plus</span>
              <select className="input-field" value={form.apply_max} onChange={set('apply_max')}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
              <span>par jour</span>
            </label>
            {form.apply_mode === 'live' && (
              <label className="morning-check">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
                <span>J’autorise douzCv à envoyer mon CV et ces messages en mon nom, sans me redemander. Je peux arrêter à tout moment.</span>
              </label>
            )}
          </div>
        )}

        <h3 className="morning-step">Quelles offres ?</h3>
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

        <div className="morning-actions">
          <button type="submit" className="app-btn app-btn--yellow" disabled={Boolean(busy)}>
            {busy === 'save' && <Loader2 size={16} className="spin-animate" aria-hidden="true" />}
            {settings.enabled ? 'Enregistrer' : form.apply_mode === 'live' ? 'Activer les envois' : 'Activer'}
          </button>
          <button type="button" className="app-btn app-btn--ghost" onClick={showExample} disabled={Boolean(busy) || !form.cv_id}>
            {busy === 'example' ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            {busy === 'example' ? 'Lecture des sites (environ 30 s)…' : 'Voir un exemple maintenant'}
          </button>
          {settings.enabled && (
            <button type="button" className="app-btn app-btn--ghost" onClick={stop} disabled={Boolean(busy)}><Power size={16} aria-hidden="true" /> Arrêter</button>
          )}
        </div>
        <p className="morning-note">7 h au Cameroun, au Gabon, au Congo et au Tchad&nbsp;; 6&nbsp;h en Côte d’Ivoire.</p>
        <p className={`morning-message${message?.error ? ' is-error' : ''}`} role="status">{message?.text}</p>
      </form>

      {example && (
        <article className="morning-card morning-example">
          <p className="report-kicker">Exemple, rien n’a été envoyé</p>
          <h3 className="report-title">{example.title}</h3>
          <MorningReportCard report={example} sends={sends} />
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={showExample} disabled={Boolean(busy)}><RefreshCw size={14} aria-hidden="true" /> Relire les sites</button>
          {example.message && (
            <>
              <h3 className="morning-example-mail">Exemple de candidature écrite par l’IA</h3>
              <ReportText text={`À : ${example.message.to}\nObjet : ${example.message.subject}\n\n${example.message.body}`} />
            </>
          )}
        </article>
      )}

      {(settings.apply_mode !== 'off' || sends.length > 0) && <AutoSends sends={sends} onRemove={removeSend} />}

      <div className="morning-card">
        <h3>Vos derniers rapports</h3>
        {reports.length ? reports.map((report) => (
          <details key={report.id} className="morning-report">
            <summary><time dateTime={report.day}>{dayFormat.format(new Date(report.day))}</time> <span>{report.title}</span></summary>
            <MorningReportCard report={report} sends={sends} />
          </details>
        )) : <p className="morning-note">Pas encore de rapport. Le premier apparaîtra ici.</p>}
      </div>

      {isConnectOpen && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setIsConnectOpen(false)} />}
    </section>
  )
}
