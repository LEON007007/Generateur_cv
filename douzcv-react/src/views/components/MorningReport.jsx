import React, { useEffect, useRef, useState } from 'react'
import { useUser } from '@clerk/react'
import { ArrowRight, BellRing, Check, CheckCircle2, ChevronDown, ChevronsRight, Clock, FileText, FlaskConical, Laptop, Loader2, Lock, Mail, MapPin, Power, RefreshCw, Send, ShieldCheck, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { uploadAutoCv } from '../../controllers/autoCvController'
import { listMorningReports, previewMorningReport, removeQueuedSend, saveMorningSettings, sendTrialEmail } from '../../controllers/matinController'
import { listSavedCvs } from '../../controllers/savedCvController'
import { useAutoSends } from '../../models/autoSendStore'
import AiLogo from './AiLogo'
import AutoSends from './AutoSends'
import GmailConnectDialog from './GmailConnectDialog'
import MorningReportCard from './MorningReportCard'
import ReviewList from './ReviewList'
import TickCard from './TickCard'
import '../styles/morning.css'

// Mêmes noms de pays que dans les offres lues par le serveur.
const COUNTRIES = [
  'Cameroun', 'Gabon', 'Congo', 'RD Congo', 'Tchad', 'Centrafrique', 'Guinée équatoriale', 'Côte d\'Ivoire', 'Sénégal', 'Bénin', 'Burkina Faso', 'Nigeria', 'Ghana',
  'Maroc', 'Tunisie', 'Algérie', 'Kenya', 'Ouganda', 'Zambie', 'Zimbabwe', 'Afrique du Sud', 'Angola', 'Maurice'
]
const APPLY_MODES = [
  { value: 'live', icon: Send, label: 'Postuler à ma place', help: 'Vos candidatures partent toutes seules chez les recruteurs. Adresse gratuite (Gmail, Yahoo…) : nous vous demandons d’abord.' },
  { value: 'off', icon: BellRing, label: 'Me montrer les offres', help: 'Vous les recevez chaque matin, et vous postulez.' },
  { value: 'test', icon: FlaskConical, label: 'Faire un essai', help: 'Nous écrivons vos candidatures et vous les envoyons, à vous seul. Aucun recruteur ne les reçoit.' }
]
const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
// Les envois s'arrêtent après 48 h sans visite (applyPause sur le serveur, envoi_claim dans la base).
// Heure annoncée : 47 h, car la visite n'est notée qu'une fois par heure (NotificationBell).
const returnFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric' })
const returnBefore = () => {
  const limit = new Date(Date.now() + 47 * 3600000)
  if (!limit.getHours()) limit.setHours(-1) // « 23 h » la veille : « 0 h » prête à confusion
  return returnFormat.format(limit)
}

/** Ce que douzCv fait en ce moment, en une phrase. */
const statusOf = (settings, gmail) => {
  const { enabled, apply_mode: mode, apply_max: max } = settings
  if (!enabled) return { label: 'Arrêté', title: 'Réveillez-vous avec vos offres', text: 'Chaque matin à 7 h, douzCv lit plus de 50 sites d’emploi en Afrique et trouve vos offres. Si vous voulez, il postule aussi à votre place.' }
  if (mode !== 'off' && !gmail.connected) return { label: 'Gmail à connecter', tone: 'warning', title: 'Il manque votre Gmail', text: 'Sans lui, rien ne peut partir. Vos réglages sont prêts : tout démarre dès qu’il est connecté.' }
  if (mode === 'live') return { label: 'Activé', tone: 'on', title: 'Nous postulons pour vous', text: `Jusqu’à ${max} candidature${max > 1 ? 's' : ''} par jour, avec votre CV joint.` }
  if (mode === 'test') return { label: 'Essai', tone: 'trial', title: 'Vous êtes en mode essai', text: 'Vos candidatures arrivent dans votre boîte, pour que vous voyiez ce qu’elles donnent.' }
  return { label: 'Activé', tone: 'on', title: 'Vos offres arrivent chaque matin', text: 'À 7 h, dans votre boîte et dans la cloche.' }
}

/** Résultat d'une action, là où la personne regarde : vert ou rouge, jamais une petite ligne. */
function Flash({ message }) {
  if (!message) return null
  const Icon = message.error ? TriangleAlert : CheckCircle2
  return <p className={`morning-flash${message.error ? ' is-error' : ''}`} role={message.error ? 'alert' : 'status'}><Icon size={18} aria-hidden="true" /> <span>{message.text}</span></p>
}

/**
 * Onglet « Envoi automatique ». Ordre : ce qui se passe, ce qui bloque, ce qui attend un accord, les offres trouvées, puis les réglages.
 */
export default function MorningReport({ settings, defaultCvId, onChange }) {
  const { user } = useUser()
  const gmail = getGmailStatus(user)
  const [cvs, setCvs] = useState([])
  const [reports, setReports] = useState([])
  const { sends: allSends, reviews, preview, draft, load: loadSends } = useAutoSends()
  // Réglages à l'écran : ceux du compte, puis les changements pas encore validés.
  const { consent, ...form } = {
    ...settings, cv_id: settings.cv_id || defaultCvId || '', consent: Boolean(settings.consent_at) && settings.apply_mode === 'live', ...draft
  }
  const change = (values) => useAutoSends.setState((state) => ({ draft: { ...state.draft, ...values } }))
  // Une candidature à valider a sa propre carte ; après 48 h sans réponse, elle ne s'affiche plus.
  const sends = allSends.filter((send) => send.status !== 'review')
  const reportSends = [...sends, ...reviews]
  const [isEditing, setIsEditing] = useState(Boolean(draft))
  const [pointed, setPointed] = useState('') // ce que la personne vient de demander, et qui s'éclaire : '' | 'form' | 'cv' | 'consent'
  const [busy, setBusy] = useState('') // '' | 'save' | 'preview' | 'trial'
  const [message, setMessage] = useState(null) // { at: action, error?: boolean, text }
  const [deadline] = useState(returnBefore)
  const [isConnectOpen, setIsConnectOpen] = useState(false)
  const topRef = useRef(null)
  const formRef = useRef(null)
  const cvRef = useRef(null)
  const consentRef = useRef(null)
  const offersRef = useRef(null)

  useEffect(() => {
    const failed = (error) => setMessage({ error: true, text: error.message })
    listSavedCvs().then(setCvs, failed)
    loadSends().catch(failed)
    listMorningReports().then(setReports, failed)
  }, [loadSends])

  const lockOf = (mode) => (mode !== 'off' && !gmail.connected ? 'Connectez d’abord votre Gmail.' : '')

  const set = (field) => (event) => change({ [field]: event.target.type === 'checkbox' ? event.target.checked : event.target.value })
  const show = (ref, block = 'start') => requestAnimationFrame(() => ref.current?.scrollIntoView({ block, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))

  const openSettings = () => {
    setIsEditing(true)
    setPointed('form')
    show(formRef)
  }
  const changeCv = () => {
    setIsEditing(true)
    setPointed('cv')
    show(cvRef, 'center')
  }
  // Passer aux vrais envois : le choix est fait, il reste l'accord à cocher puis à valider.
  const goLive = () => {
    change({ apply_mode: 'live' })
    setIsEditing(true)
    setPointed('consent')
    show(consentRef, 'center')
  }
  const closeSettings = () => {
    useAutoSends.setState({ draft: null })
    setIsEditing(false)
    show(topRef)
  }

  const run = async (name, action) => {
    setBusy(name)
    setMessage(null)
    try {
      await action()
    } catch (error) {
      setMessage({ at: name, error: true, text: error.message })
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
    useAutoSends.setState({ draft: null })
    await loadSends()
  }
  const submit = (event) => {
    event.preventDefault()
    const wasEnabled = settings.enabled
    run('save', async () => {
      await save(true)
      setMessage({ text: wasEnabled ? 'Réglages validés. Ils comptent dès le prochain matin, à 7 h.' : 'C’est parti ! Vos premières offres arrivent au prochain matin, à 7 h.' })
      closeSettings()
    })
  }
  const stop = () => run('save', async () => {
    onChange(await saveMorningSettings(user.id, { enabled: false }))
    await loadSends()
    setMessage({ text: 'C’est arrêté. Plus rien ne part, plus rien n’arrive.' })
    closeSettings()
  })
  const removeSend = (id) => run('remove', async () => { await removeQueuedSend(id); await loadSends() })
  const sendTrial = () => run('trial', async () => {
    await save(settings.enabled)
    const { title, sample } = await sendTrialEmail()
    await loadSends()
    setMessage({ at: 'trial', text: `Ouvrez votre boîte ${gmail.email} : voilà ce que lira un recruteur. ${sample ? 'Aucune offre avec l’e-mail du recruteur ne vous allait, alors nous avons répondu à une annonce inventée.' : `Le message répond à l’offre « ${title} ».`} Il vous plaît ? Choisissez « Postuler à ma place ».` })
  })
  const isStopped = !settings.enabled
  const isFormOpen = isStopped || isEditing
  const showOffers = () => run('preview', async () => {
    // Les réglages à l'écran comptent, mais regarder ses offres ne doit jamais activer l'envoi réel : ce choix passe par « Valider les réglages ».
    if (draft || isStopped) {
      if (form.apply_mode === 'live' && settings.apply_mode !== 'live') throw new Error('Validez d’abord ce choix, puis regardez vos offres.')
      await save(settings.enabled)
    }
    useAutoSends.setState({ preview: { ...await previewMorningReport(), at: Date.now() } })
    show(offersRef)
  })

  const status = statusOf(settings, gmail)
  const isBlocked = status.tone === 'warning'
  const isApplying = settings.enabled && settings.apply_mode !== 'off'
  const isTrial = isApplying && settings.apply_mode === 'test' && gmail.connected
  const cvTitle = cvs.find((cv) => cv.id === settings.cv_id)?.title
  // Deux CV peuvent porter le même titre : la date les départage.
  const cvName = (cv) => (cvs.some((other) => other !== cv && other.title === cv.title) ? `${cv.title} (${shortDay.format(new Date(cv.updatedAt))})` : cv.title)
  const place = [[settings.city, settings.country].filter(Boolean).join(', '), settings.remote ? 'télétravail' : ''].filter(Boolean).join(' et ')
  // Les offres demandées à l'instant passent devant celles de 7 h.
  const todayReport = reports[0]?.day === new Date().toISOString().slice(0, 10) ? reports[0] : null
  const shown = preview || todayReport
  const history = reports.filter((report) => report !== shown)
  return (
    <section className="morning" aria-labelledby="morning-title" ref={topRef}>
      <div className="morning-card morning-status">
        <p className={`morning-status-label${status.tone ? ` is-${status.tone}` : ''}`}>{status.label}</p>
        <h2 id="morning-title">{status.title}</h2>
        <p>{status.text}</p>
        {!isStopped && (
          <div className="morning-cv">
            <span className="morning-arrow" aria-hidden="true"><ChevronsRight size={20} strokeWidth={2.6} /></span>
            <p><span>CV utilisé</span> <strong translate="no">{cvTitle || '…'}</strong></p>
            <button type="button" className="app-btn morning-cv-change" onClick={changeCv}><FileText size={16} aria-hidden="true" /> Changer de CV</button>
          </div>
        )}
        {!isStopped && place && <p className="morning-place"><MapPin size={16} aria-hidden="true" /> {place}</p>}
        {isTrial && (
          <div className="morning-notice is-green">
            <ShieldCheck size={20} aria-hidden="true" />
            <p><strong>Aucun recruteur ne reçoit rien</strong> pour l’instant. Prêt à postuler pour de vrai ?</p>
            <button type="button" className="app-btn app-btn--primary" onClick={goLive}><Send size={16} aria-hidden="true" /> Passer aux vrais envois</button>
          </div>
        )}
        {isApplying && gmail.connected && (
          <div className="morning-notice">
            <Clock size={20} aria-hidden="true" />
            <p>Repassez avant <strong>{deadline}</strong>, sinon les envois s’arrêtent.</p>
          </div>
        )}
        <div className="morning-status-actions">
          {isBlocked && <button type="button" className="app-btn app-btn--yellow" onClick={() => setIsConnectOpen(true)}><Mail size={17} aria-hidden="true" /> Connecter Gmail</button>}
          <button type="button" className={`app-btn ${isBlocked ? 'app-btn--ghost' : 'app-btn--yellow'}`} onClick={showOffers} disabled={Boolean(busy) || !form.cv_id}>
            {busy === 'preview' ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
            {busy === 'preview' ? 'Recherche (environ 40 s)…' : shown ? 'Actualiser' : 'Voir mes offres'}
          </button>
          <button type="button" className="app-btn app-btn--ghost" onClick={openSettings}><SlidersHorizontal size={17} aria-hidden="true" /> {isStopped ? 'Choisir mes réglages' : 'Mes réglages'}</button>
        </div>
      </div>
      {message && (!message.at || message.at === 'preview' || message.at === 'remove') && <Flash message={message} />}

      {!gmail.connected && !isBlocked && (
        <div className="morning-alert">
          <Mail size={20} aria-hidden="true" />
          <p><strong>Connectez votre Gmail</strong> pour recevoir vos offres par e-mail et laisser douzCv postuler.</p>
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => setIsConnectOpen(true)}>Connecter <ArrowRight size={15} aria-hidden="true" /></button>
        </div>
      )}

      <ReviewList />

      {shown && (
        <article className="morning-card morning-offers" ref={offersRef}>
          <h3>{shown.title.replace(/^Ce matin : (.)/, (_, first) => first.toUpperCase())}</h3>
          <p className="morning-kicker">{preview ? 'Cherchées à l’instant, rien n’a été envoyé' : 'Reçues ce matin à 7 h'}</p>
          <MorningReportCard report={shown} sends={reportSends} />
          {shown.message && (
            <details className="morning-letter">
              <summary><AiLogo size={24} /> <span>Lire le message que nous enverrions</span> <ChevronDown size={18} aria-hidden="true" /></summary>
              <dl translate="no">
                <div><dt>À</dt><dd>{shown.message.to}</dd></div>
                <div><dt>Objet</dt><dd>{shown.message.subject}</dd></div>
              </dl>
              <p className="morning-text" translate="no">{shown.message.body}</p>
            </details>
          )}
        </article>
      )}

      {isFormOpen && (
        <form className={`morning-card morning-form${pointed === 'form' ? ' is-pointed' : ''}`} ref={formRef} onSubmit={submit} onAnimationEnd={({ animationName }) => { if (['section-flash', 'field-glow'].includes(animationName)) setPointed('') }}>
          <h3>Mes réglages</h3>
          <fieldset className="morning-apply">
            <legend>Que doit faire douzCv ?</legend>
            {APPLY_MODES.map(({ value, icon: Icon, label, help }) => {
              const lock = lockOf(value)
              return (
                <label key={value} className={`morning-mode${form.apply_mode === value ? ' is-active' : ''}${lock ? ' is-locked' : ''}`}>
                  <input type="radio" name="apply_mode" value={value} checked={form.apply_mode === value} onChange={set('apply_mode')} disabled={Boolean(lock)} />
                  <Icon size={20} aria-hidden="true" />
                  <span className="morning-mode-text">
                    <strong>{label}</strong>
                    <span>{help}</span>
                    {lock && <span className="morning-lock"><Lock size={14} aria-hidden="true" /> {lock}</span>}
                  </span>
                  <span className="morning-mode-check" aria-hidden="true"><Check size={14} strokeWidth={3.4} /></span>
                </label>
              )
            })}
          </fieldset>
          {form.apply_mode !== 'off' && (
            <div className="morning-apply-more">
              {form.apply_mode === 'test' && (
                <div className="morning-trial">
                  <p>Envie de voir tout de suite ? Recevez un vrai message dans votre boîte.</p>
                  <button type="button" className="app-btn app-btn--ghost" onClick={sendTrial} disabled={Boolean(busy) || !form.cv_id || !gmail.connected}>
                    {busy === 'trial' ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <AiLogo size={20} />}
                    {busy === 'trial' ? 'Écriture (environ 1 min)…' : 'M’envoyer un essai'}
                  </button>
                  {message?.at === 'trial' && <Flash message={message} />}
                </div>
              )}
              <label className="morning-max">
                <span>Pas plus de</span>
                <select className="input-field" value={form.apply_max} onChange={set('apply_max')}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
                </select>
                <span>par jour</span>
              </label>
              <details className="morning-how">
                <summary>Comment ça se passe <ChevronDown size={18} aria-hidden="true" /></summary>
                <ul>
                  <li><strong>7&nbsp;h</strong> Nous gardons les offres qui vous vont vraiment et qui donnent l’e-mail du recruteur.</li>
                  <li><strong>8&nbsp;h&nbsp;10</strong> {form.apply_mode === 'live' ? 'Le premier message part de votre Gmail, à votre nom, CV joint.' : 'Le premier message arrive dans votre boîte, CV joint.'}</li>
                  <li><strong>Ensuite</strong> Un message par heure, jusqu’à 18&nbsp;h&nbsp;10. Jamais deux fois la même offre.</li>
                  <li><strong>48&nbsp;h</strong> Sans visite de votre part, les envois s’arrêtent. Ils repartent dès que vous revenez.</li>
                </ul>
              </details>
              {form.apply_mode === 'live' && (
                <div className={`morning-consent${pointed === 'consent' ? ' is-sparkling' : ''}`} ref={consentRef}>
                  <TickCard stamp="Bon pour accord" title="Votre accord" checked={consent} onChange={(event) => change({ consent: event.target.checked })} required>
                    J’autorise douzCv à envoyer mon CV et ces messages en mon nom, sans me redemander, sauf si l’adresse du recruteur est gratuite. Je peux arrêter à tout moment.
                  </TickCard>
                </div>
              )}
            </div>
          )}

          <h4>Que cherchez-vous ?</h4>
          <div className="morning-fields">
            <label ref={cvRef}>
              <span>Avec quel CV ?</span>
              <span className={`cv-field${pointed === 'cv' ? ' is-sparkling' : ''}`}>
                <select className="input-field cv-select" value={form.cv_id} onChange={set('cv_id')} required>
                  <option value="">Choisir un CV</option>
                  {cvs.map((cv) => <option key={cv.id} value={cv.id}>{cvName(cv)}</option>)}
                </select>
              </span>
            </label>
            <label>
              <span>Dans quel pays ?</span>
              <select className="input-field" value={form.country} onChange={set('country')}>
                {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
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

          <div className="morning-validate">
            {message?.at === 'save' && <Flash message={message} />}
            <button type="submit" className="app-btn app-btn--yellow" disabled={Boolean(busy)}>
              {busy === 'save' ? <Loader2 size={18} className="spin-animate" aria-hidden="true" /> : <Check size={18} strokeWidth={2.8} aria-hidden="true" />} Valider les réglages
            </button>
            {!isStopped && <button type="button" className="app-btn app-btn--ghost" onClick={closeSettings} disabled={Boolean(busy)}>Annuler</button>}
          </div>
          {!isStopped && <button type="button" className="morning-stop" onClick={stop} disabled={Boolean(busy)}><Power size={16} aria-hidden="true" /> Arrêter l’envoi automatique</button>}
        </form>
      )}

      {(settings.apply_mode !== 'off' || sends.length > 0) && <AutoSends sends={sends} onRemove={removeSend} />}

      <div className="morning-card">
        <h3>{shown && !preview ? 'Vos matins précédents' : 'Vos rapports du matin'}</h3>
        {history.length ? history.map((report) => (
          <details key={report.id} className="morning-report">
            <summary>
              <span className="morning-row"><strong>{report.title}</strong><time dateTime={report.day}>{dayFormat.format(new Date(report.day))}</time></span>
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <MorningReportCard report={report} sends={reportSends} />
          </details>
        )) : <p className="morning-note">Rien encore. Votre prochain rapport arrivera ici, à 7 h.</p>}
      </div>

      {isConnectOpen && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setIsConnectOpen(false)} />}
    </section>
  )
}
