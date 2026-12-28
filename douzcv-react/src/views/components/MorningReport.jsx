import React, { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { CheckCircle2, Eye, Laptop, Loader2, Lock, Mail, Power, RefreshCw, Send } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { uploadAutoCv } from '../../controllers/autoCvController'
import { listMorningReports, previewMorningReport, removeQueuedSend, saveMorningSettings, sendTrialEmail } from '../../controllers/matinController'
import { listSavedCvs } from '../../controllers/savedCvController'
import { useAutoSends } from '../../models/autoSendStore'
import AutoSends from './AutoSends'
import GmailConnectDialog from './GmailConnectDialog'
import MorningReportCard from './MorningReportCard'
import ReviewList from './ReviewList'
import TickCard from './TickCard'
import '../styles/morning.css'

// Mêmes noms de pays que dans les offres lues par le serveur.
const COUNTRIES = ['Cameroun', 'Gabon', 'Congo', 'RD Congo', 'Tchad', 'Côte d\'Ivoire', 'Nigeria', 'Ghana']
const APPLY_MODES = [
  { value: 'off', label: 'Me montrer les offres', help: 'Vous les recevez chaque matin. C’est vous qui postulez.' },
  { value: 'test', label: 'Faire un essai', help: 'Nous écrivons vos candidatures, mais nous vous les envoyons à vous. Aucun recruteur ne reçoit rien.' },
  { value: 'live', label: 'Postuler à ma place', help: 'Vos candidatures partent toutes seules chez les recruteurs. Si l’un d’eux utilise une adresse gratuite (Gmail, Yahoo…), nous vous demandons d’abord.' }
]
const dayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
// Les envois s'arrêtent après 48 h sans visite (applyPause sur le serveur, envoi_claim dans la base).
// Heure annoncée : 47 h, car la visite n'est notée qu'une fois par heure (NotificationBell).
const returnFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric' })
const returnBefore = () => {
  const limit = new Date(Date.now() + 47 * 3600000)
  if (!limit.getHours()) limit.setHours(-1) // « 23 h » la veille : « 0 h » prête à confusion
  return returnFormat.format(limit)
}

/** Texte du rapport : les adresses web deviennent des liens. */
function ReportText({ text, ...props }) {
  return (
    <p className="morning-text" {...props}>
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
  const { sends: allSends, reviews, load: loadSends } = useAutoSends()
  // Une candidature à valider a sa propre carte ; après 48 h sans réponse, elle ne s'affiche plus.
  const sends = allSends.filter((send) => send.status !== 'review')
  const reportSends = [...sends, ...reviews]
  const [consent, setConsent] = useState(Boolean(settings.consent_at) && settings.apply_mode === 'live')
  const [example, setExample] = useState(null)
  const [busy, setBusy] = useState('') // '' | 'save' | 'example' | 'trial'
  const [message, setMessage] = useState(null) // { error?: boolean, text }
  const [deadline] = useState(returnBefore)
  const [isConnectOpen, setIsConnectOpen] = useState(false)

  useEffect(() => {
    listSavedCvs().then(setCvs, (error) => setMessage({ error: true, text: error.message }))
    loadSends().catch((error) => setMessage({ error: true, text: error.message }))
    listMorningReports().then(setReports, (error) => setMessage({ error: true, text: error.message }))
  }, [loadSends])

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
    if (form.apply_mode === 'live' && !consent) throw new Error('Cochez « Votre accord » pour que douzCv postule à votre place.')
    onChange(await saveMorningSettings(user.id, {
      enabled, cv_id: form.cv_id || null, country: form.country, city: form.city.trim(), remote: form.remote,
      apply_mode: form.apply_mode, apply_max: Number(form.apply_max),
      consent_at: form.apply_mode === 'live' ? settings.consent_at || new Date().toISOString() : null,
      // Reprend après une pause : visite signalée, refus de Gmail oubliés, PDF à jour.
      ...(applies && { apply_failures: 0, last_seen_at: new Date().toISOString(), pdf_for: await uploadAutoCv(user.id, form.cv_id) })
    }))
    await loadSends()
  }
  const submit = (event) => {
    event.preventDefault()
    const wasEnabled = settings.enabled
    run('save', async () => {
      await save(true)
      setMessage({ text: wasEnabled ? 'C’est enregistré. Cela compte dès le prochain matin, à 7 h.' : 'C’est parti ! Vos premières offres arrivent au prochain matin, à 7 h.' })
    })
  }
  const stop = () => run('save', async () => {
    onChange(await saveMorningSettings(user.id, { enabled: false }))
    await loadSends()
    setMessage({ text: 'C’est arrêté. Plus rien ne part, plus rien n’arrive.' })
  })
  const removeSend = (id) => run('save', async () => { await removeQueuedSend(id); await loadSends() })
  const sendTrial = () => run('trial', async () => {
    await save(settings.enabled)
    const { title, sample } = await sendTrialEmail()
    await loadSends()
    setMessage({ text: `Ouvrez votre boîte ${gmail.email} : voilà ce que lira un recruteur. ${sample ? 'Aucune offre ne vous allait aujourd’hui, alors nous avons répondu à une annonce inventée.' : `Le message répond à l’offre « ${title} ».`} Il vous plaît ? Vous pouvez maintenant choisir « Postuler à ma place ».` })
  })
  const showExample = () => run('example', async () => {
    // Un exemple ne doit jamais activer l'envoi réel : ce choix passe par « Enregistrer ».
    if (form.apply_mode === 'live' && settings.apply_mode !== 'live') throw new Error('Enregistrez d’abord ce choix, ou regardez l’exemple avec « Faire un essai ».')
    await save(settings.enabled)
    setExample(await previewMorningReport())
  })

  return (
    <section className="morning" aria-labelledby="morning-title">
      <ReviewList />

      <form className="morning-card" onSubmit={submit}>
        <header className="morning-head">
          <span className="morning-icon" aria-hidden="true"><Send size={24} /></span>
          <div>
            <h2 id="morning-title">Envoi automatique</h2>
            <p>Chaque matin à 7&nbsp;h, douzCv lit 14 sites d’emploi pour vous et vous envoie les offres qui vous ressemblent. Si vous voulez, il postule aussi à votre place.</p>
          </div>
          <span className={`morning-state${settings.enabled ? ' is-on' : ''}`}>{settings.enabled ? 'Activé' : 'Arrêté'}</span>
        </header>

        {gmail.connected ? (
          <p className="morning-mail is-ok"><CheckCircle2 size={16} aria-hidden="true" /> <span>Vos offres arrivent chez <strong>{gmail.email}</strong> et dans la cloche.</span></p>
        ) : (
          <p className="morning-mail">
            <Mail size={16} aria-hidden="true" /> <span>Connectez votre Gmail : sans lui, douzCv ne peut ni vous écrire, ni postuler pour vous. Vos offres restent visibles dans la cloche.</span>
            <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => setIsConnectOpen(true)}>Connecter Gmail</button>
          </p>
        )}

        <fieldset className="morning-apply">
          <legend>Que doit faire douzCv ?</legend>
          {APPLY_MODES.map(({ value, label, help }) => (
            <label key={value} className={`morning-mode${form.apply_mode === value ? ' is-active' : ''}`}>
              <input type="radio" name="apply_mode" value={value} checked={form.apply_mode === value} onChange={set('apply_mode')} disabled={(value !== 'off' && !gmail.connected) || (value === 'live' && !isLiveReady)} />
              <span><strong>{label}</strong><small>{help}</small>{value === 'live' && !isLiveReady && <small className="morning-lock"><Lock size={13} aria-hidden="true" /> Faites d’abord un essai, pour voir ce que lira le recruteur.</small>}</span>
            </label>
          ))}
        </fieldset>
        {form.apply_mode !== 'off' && (
          <div className="morning-apply-more">
            <ol className="morning-path">
              <li><strong>7&nbsp;h</strong><span>Nous gardons les offres qui vous vont vraiment (au moins 75 sur 100) et qui donnent l’e-mail du recruteur.</span></li>
              <li><strong>8&nbsp;h&nbsp;10</strong><span>Nous écrivons à la première entreprise, avec votre parcours, et nous joignons votre CV.</span></li>
              <li><strong>{form.apply_mode === 'live' ? 'Départ' : 'Essai'}</strong><span>{form.apply_mode === 'live' ? 'Le message part de votre Gmail, à votre nom, comme si vous l’aviez envoyé.' : 'Le message arrive dans votre boîte. Lisez-le comme si vous étiez le recruteur.'}</span></li>
              <li><strong>Ensuite</strong><span>Un message par heure, pas plus, jusqu’à 18&nbsp;h&nbsp;10. Jamais deux fois la même offre.</span></li>
            </ol>
            <div className="morning-alive">
              <strong className="morning-alive-hours">48&nbsp;h</strong>
              <div>
                <h3>Passez nous voir au moins tous les deux jours</h3>
                <p>Si vous n’ouvrez pas douzCv pendant 48&nbsp;h, nous arrêtons d’envoyer. Tout repart dès que vous revenez.</p>
                {settings.enabled && settings.apply_mode !== 'off' && <p className="morning-alive-date">Prochaine visite avant&nbsp;: <strong>{deadline}</strong></p>}
              </div>
            </div>
            {form.apply_mode === 'test' && (
              <div className="morning-trial">
                <p>Envie de voir tout de suite ? Recevez un vrai message dans votre boîte.</p>
                <button type="button" className="app-btn app-btn--primary" onClick={sendTrial} disabled={Boolean(busy) || !form.cv_id}>
                  {busy === 'trial' ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                  {busy === 'trial' ? 'Nous écrivons votre message (environ 1 min)…' : 'M’envoyer un essai maintenant'}
                </button>
              </div>
            )}
            <label className="morning-max">
              <span>Pas plus de</span>
              <select className="input-field" value={form.apply_max} onChange={set('apply_max')}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
              <span>par jour</span>
            </label>
            {form.apply_mode === 'live' && (
              <TickCard stamp="Bon pour accord" title="Votre accord" checked={consent} onChange={(event) => setConsent(event.target.checked)} required>
                J’autorise douzCv à envoyer mon CV et ces messages en mon nom, sans me redemander, sauf si l’adresse du recruteur est gratuite. Je peux arrêter à tout moment.
              </TickCard>
            )}
          </div>
        )}

        <h3 className="morning-step">Que cherchez-vous ?</h3>
        <div className="morning-fields">
          <label>
            <span>Avec quel CV ?</span>
            <select className="input-field" value={form.cv_id} onChange={set('cv_id')} required>
              <option value="">Choisir un CV</option>
              {cvs.map((cv) => <option key={cv.id} value={cv.id}>{cv.title}</option>)}
            </select>
          </label>
          <label>
            <span>Dans quel pays ?</span>
            <select className="input-field" value={form.country} onChange={set('country')}>
              {COUNTRIES.map((country) => <option key={country}>{country}</option>)}
            </select>
          </label>
          <label>
            <span>Quelle ville ? (vide : partout)</span>
            <input className="input-field" value={form.city} onChange={set('city')} maxLength={60} placeholder="Douala" autoComplete="address-level2" />
          </label>
        </div>
        <TickCard icon={Laptop} title="Montrer aussi le télétravail" checked={form.remote} onChange={set('remote')}>
          Vous travaillez de chez vous, même pour une entreprise à l’étranger.
        </TickCard>

        <div className="morning-actions">
          <button type="submit" className="app-btn app-btn--yellow" disabled={Boolean(busy)}>
            {busy === 'save' && <Loader2 size={16} className="spin-animate" aria-hidden="true" />}
            {settings.enabled ? 'Enregistrer' : form.apply_mode === 'live' ? 'Activer les envois' : 'Activer'}
          </button>
          <button type="button" className="app-btn app-btn--ghost" onClick={showExample} disabled={Boolean(busy) || !form.cv_id}>
            {busy === 'example' ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            {busy === 'example' ? 'Nous lisons les sites (environ 30 s)…' : 'Voir un exemple'}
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
          <MorningReportCard report={example} sends={reportSends} />
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={showExample} disabled={Boolean(busy)}><RefreshCw size={14} aria-hidden="true" /> Relire les sites</button>
          {example.message && (
            <>
              <h3 className="morning-example-mail">Voici le message que nous enverrions</h3>
              <ReportText translate="no" text={`À : ${example.message.to}\nObjet : ${example.message.subject}\n\n${example.message.body}`} />
            </>
          )}
        </article>
      )}

      {(settings.apply_mode !== 'off' || sends.length > 0) && <AutoSends sends={sends} onRemove={removeSend} />}

      <div className="morning-card">
        <h3>Vos rapports du matin</h3>
        {reports.length ? reports.map((report) => (
          <details key={report.id} className="morning-report">
            <summary><time dateTime={report.day}>{dayFormat.format(new Date(report.day))}</time> <span>{report.title}</span></summary>
            <MorningReportCard report={report} sends={reportSends} />
          </details>
        )) : <p className="morning-note">Rien encore. Votre premier rapport arrivera ici, à 7 h.</p>}
      </div>

      {isConnectOpen && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setIsConnectOpen(false)} />}
    </section>
  )
}
