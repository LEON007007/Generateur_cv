import React, { useEffect, useRef, useState } from 'react'
import { useUser } from '@clerk/react'
import { ArrowRight, BellRing, Check, CheckCircle2, ChevronDown, ChevronsRight, Clock, FileText, FlaskConical, Laptop, Loader2, Lock, Mail, MapPin, Power, RefreshCw, Search, Send, ShieldCheck, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { uploadAutoCv } from '../../controllers/autoCvController'
import { listMorningReports, previewMorningReport, removeQueuedSend, saveMorningSettings, sendTrialEmail } from '../../controllers/matinController'
import { listSavedCvs } from '../../controllers/savedCvController'
import { useAutoSends } from '../../models/autoSendStore'
import { replacesRunning } from '../../models/morningReport'
import AiLogo from './AiLogo'
import AppDialog from './AppDialog'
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
  { value: 'live', icon: Send, label: 'Postuler à ma place', help: 'douzCv écrit aux recruteurs et joint votre CV. Vous n’avez rien à faire. Si le recruteur utilise une adresse gratuite (Gmail, Yahoo…), nous vous demandons d’abord.' },
  { value: 'off', icon: BellRing, label: 'Me montrer les offres', help: 'Vous recevez la liste chaque matin. C’est vous qui écrivez aux recruteurs.' },
  { value: 'test', icon: FlaskConical, label: 'Faire un essai', help: 'Les messages arrivent chez vous, pas chez les recruteurs. Vous voyez ce que ça donne, sans risque.' }
]
// Pour la personne qui découvre : ce qui va se passer, dans l'ordre.
const STEPS = [
  { icon: FileText, text: 'Vous choisissez votre CV et votre ville.' },
  { icon: Search, text: 'Chaque matin à 7 h, douzCv cherche les offres qui vous vont.' },
  { icon: Send, text: 'Il vous les montre, ou il postule à votre place. C’est vous qui décidez.' }
]
const MODE_TEXT = { live: 'douzCv postule pour vous', off: 'vous recevez les offres', test: 'essai, rien ne part aux recruteurs' }
/** Le rapport part à 7 h, heure de Douala. */
const nextMorning = () => ((new Date().getUTCHours() + 1) % 24 < 7 ? 'ce matin' : 'demain matin')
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
  if (!enabled) return { label: 'Éteint', title: 'Laissez douzCv chercher pour vous', text: 'Voici comment ça marche :' }
  if (mode !== 'off' && !gmail.connected) return { label: 'En attente', tone: 'warning', title: 'Il reste une chose : votre Gmail', text: 'Vos messages partent de votre adresse Gmail. Connectez-la, et tout démarre.' }
  if (mode === 'live') return { label: 'En marche', tone: 'on', title: 'douzCv postule pour vous', text: max > 1 ? `Chaque jour, votre CV part chez ${max} recruteurs au maximum. Vous n’avez rien à faire.` : 'Chaque jour, votre CV part chez un recruteur au maximum. Vous n’avez rien à faire.' }
  if (mode === 'test') return { label: 'Essai en cours', tone: 'trial', title: 'Pour l’instant, c’est un essai', text: 'Les messages arrivent dans votre boîte mail. Lisez-les, et voyez s’ils vous plaisent.' }
  return { label: 'En marche', tone: 'on', title: 'Vos offres arrivent chaque matin', text: 'À 7 h, dans votre boîte mail et dans la cloche, en haut de l’écran. C’est vous qui postulez.' }
}

/** Résultat d'une action, là où la personne regarde : vert ou rouge, jamais une petite ligne. */
function Flash({ message, flashRef }) {
  if (!message) return null
  const Icon = message.error ? TriangleAlert : CheckCircle2
  return <p ref={flashRef} className={`morning-flash${message.error ? ' is-error' : ''}${message.done ? ' is-sparkling' : ''}`} role={message.error ? 'alert' : 'status'}><Icon size={18} aria-hidden="true" /> <span>{message.text}</span></p>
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
  const [message, setMessage] = useState(null) // { at: action, error?: boolean, done?: boolean, text } ; `done` : réglé, on remonte dessus et il scintille
  const [isReplacing, setIsReplacing] = useState(false) // un envoi tourne déjà : on demande avant de le remplacer
  const [deadline] = useState(returnBefore)
  const [isConnectOpen, setIsConnectOpen] = useState(false)
  const topRef = useRef(null)
  const flashRef = useRef(null)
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
  const closeSettings = (target = topRef, block) => {
    useAutoSends.setState({ draft: null })
    setIsEditing(false)
    show(target, block)
  }
  // Tout est réglé : la page remonte sur le message, qui scintille.
  const finish = (text) => {
    setMessage({ done: true, text })
    closeSettings(flashRef, 'center')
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
    if (form.apply_mode === 'live' && !consent) throw new Error('Il manque votre accord : cochez la case juste au-dessus.')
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
  const launch = () => run('save', async () => {
    const wasEnabled = settings.enabled
    const isOther = replacesRunning(settings, form)
    await save(true)
    if (isOther) {
      // Les messages prévus répondaient à l'ancien choix : ils ne partent plus.
      await Promise.all(useAutoSends.getState().sends.filter((send) => send.status === 'queued').map((send) => removeQueuedSend(send.id)))
      await loadSends()
    }
    finish(isOther ? `C’est fait : l’ancien envoi est arrêté. Le nouveau commence ${nextMorning()}, à 7 h.`
      : wasEnabled ? `C’est enregistré. Vos changements comptent dès ${nextMorning()}, à 7 h.`
      : `C’est parti ! Vos premières offres arrivent ${nextMorning()}, à 7 h.`)
  })
  const submit = (event) => {
    event.preventDefault()
    if (replacesRunning(settings, form) && (form.apply_mode !== 'live' || consent)) setIsReplacing(true)
    else launch()
  }
  const stop = () => run('stop', async () => {
    onChange(await saveMorningSettings(user.id, { enabled: false }))
    await loadSends()
    finish('C’est arrêté. douzCv n’envoie plus rien.')
  })
  const removeSend = (id) => run('remove', async () => { await removeQueuedSend(id); await loadSends() })
  const sendTrial = () => run('trial', async () => {
    if (replacesRunning(settings, form)) throw new Error('Un envoi est déjà en cours. Validez d’abord vos changements, puis demandez l’exemple.')
    await save(settings.enabled)
    const { title, sample } = await sendTrialEmail()
    await loadSends()
    setMessage({ at: 'trial', text: `Ouvrez votre boîte ${gmail.email} : voilà ce que lira un recruteur. ${sample ? 'Aucune offre avec l’e-mail du recruteur ne vous allait, alors nous avons répondu à une annonce inventée.' : `Le message répond à l’offre « ${title} ».`} Il vous plaît ? Choisissez « Postuler à ma place ».` })
  })
  const isStopped = !settings.enabled
  const isFormOpen = isStopped || isEditing
  const showOffers = () => run('preview', async () => {
    // Les réglages à l'écran comptent, mais regarder ses offres ne doit jamais activer l'envoi réel ni remplacer celui qui tourne : cela passe par la validation.
    if (draft || isStopped) {
      if (replacesRunning(settings, form) || (form.apply_mode === 'live' && settings.apply_mode !== 'live')) throw new Error('Validez d’abord vos réglages, plus bas. Ensuite, regardez vos offres.')
      await save(settings.enabled)
    }
    useAutoSends.setState({ preview: { ...await previewMorningReport(), at: Date.now() } })
    show(offersRef)
  })

  const status = statusOf(settings, gmail)
  const isBlocked = status.tone === 'warning'
  const isApplying = settings.enabled && settings.apply_mode !== 'off'
  const isTrial = isApplying && settings.apply_mode === 'test' && gmail.connected
  const titleOf = (id) => cvs.find((cv) => cv.id === id)?.title || '…'
  const cvTitle = titleOf(settings.cv_id)
  // Deux CV peuvent porter le même titre : la date les départage.
  const cvName = (cv) => (cvs.some((other) => other !== cv && other.title === cv.title) ? `${cv.title} (${shortDay.format(new Date(cv.updatedAt))})` : cv.title)
  const place = [[settings.city, settings.country].filter(Boolean).join(', '), settings.remote ? 'télétravail' : ''].filter(Boolean).join(' et ')
  const queuedCount = sends.filter((send) => send.status === 'queued').length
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
        {isStopped && <ol className="morning-steps">{STEPS.map(({ icon: Icon, text }) => <li key={text}><Icon size={20} aria-hidden="true" /> <span>{text}</span></li>)}</ol>}
        {!isStopped && (
          <div className="morning-cv">
            <span className="morning-arrow" aria-hidden="true"><ChevronsRight size={20} strokeWidth={2.6} /></span>
            <p><span>Il cherche avec ce CV</span> <strong translate="no">{cvTitle}</strong></p>
            <button type="button" className="app-btn morning-cv-change" onClick={changeCv}><FileText size={16} aria-hidden="true" /> Changer de CV</button>
          </div>
        )}
        {!isStopped && place && <p className="morning-place"><MapPin size={16} aria-hidden="true" /> {place}</p>}
        {isTrial && (
          <div className="morning-notice is-green">
            <ShieldCheck size={20} aria-hidden="true" />
            <p><strong>Les recruteurs ne reçoivent rien</strong> pendant l’essai. Les messages vous plaisent ?</p>
            <button type="button" className="app-btn app-btn--primary" onClick={goLive}><Send size={16} aria-hidden="true" /> Écrire aux recruteurs</button>
          </div>
        )}
        {isApplying && gmail.connected && (
          <div className="morning-notice">
            <Clock size={20} aria-hidden="true" />
            <p>Ouvrez douzCv avant <strong>{deadline}</strong>. Après 2 jours sans vous voir, il arrête d’envoyer.</p>
          </div>
        )}
        <div className="morning-status-actions">
          {isBlocked && <button type="button" className="app-btn app-btn--yellow" onClick={() => setIsConnectOpen(true)}><Mail size={17} aria-hidden="true" /> Connecter Gmail</button>}
          <button type="button" className={`app-btn ${isBlocked ? 'app-btn--ghost' : 'app-btn--yellow'}`} onClick={showOffers} disabled={Boolean(busy) || !form.cv_id}>
            {busy === 'preview' ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
            {busy === 'preview' ? 'Recherche (environ 40 s)…' : shown ? 'Actualiser' : 'Voir mes offres'}
          </button>
          <button type="button" className="app-btn app-btn--ghost" onClick={openSettings}><SlidersHorizontal size={17} aria-hidden="true" /> {isStopped ? 'Choisir mes réglages' : 'Modifier'}</button>
          {!isStopped && <button type="button" className="app-btn morning-stop" onClick={stop} disabled={Boolean(busy)}><Power size={17} aria-hidden="true" /> Arrêter</button>}
        </div>
      </div>
      {message && !['save', 'trial'].includes(message.at) && <Flash message={message} flashRef={flashRef} />}

      {!gmail.connected && !isBlocked && (
        <div className="morning-alert">
          <Mail size={20} aria-hidden="true" />
          <p><strong>Connectez votre Gmail</strong> : c’est là que vos offres arrivent, et c’est de là que partent vos messages.</p>
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => setIsConnectOpen(true)}>Connecter <ArrowRight size={15} aria-hidden="true" /></button>
        </div>
      )}

      <ReviewList />

      {shown && (
        <article className="morning-card morning-offers" ref={offersRef}>
          <h3>{shown.title.replace(/^Ce matin : (.)/, (_, first) => first.toUpperCase())}</h3>
          <p className="morning-kicker">{preview ? 'Trouvées à l’instant. Rien n’a été envoyé.' : 'Trouvées ce matin à 7 h'}</p>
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
          <h3>{isStopped ? 'Deux questions, et c’est prêt' : 'Modifier'}</h3>
          {!isStopped && (
            <div className="morning-notice is-green morning-running">
              <Send size={20} aria-hidden="true" />
              <p><strong>Un envoi automatique est déjà en cours</strong>, avec le CV « <span translate="no">{cvTitle}</span> ». Il continue tant que vous n’avez pas validé.</p>
            </div>
          )}
          <fieldset className="morning-apply">
            <legend>1. Que doit faire douzCv ?</legend>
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
                  <p>Envie de voir tout de suite ? Nous vous envoyons un exemple dans votre boîte mail.</p>
                  <button type="button" className="app-btn app-btn--ghost" onClick={sendTrial} disabled={Boolean(busy) || !form.cv_id || !gmail.connected}>
                    {busy === 'trial' ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <AiLogo size={20} />}
                    {busy === 'trial' ? 'Nous écrivons (environ 1 min)…' : 'M’envoyer un exemple'}
                  </button>
                  {message?.at === 'trial' && <Flash message={message} />}
                </div>
              )}
              <label className="morning-max">
                <span>Au maximum</span>
                <select className="input-field" value={form.apply_max} onChange={set('apply_max')}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
                </select>
                <span>{Number(form.apply_max) > 1 ? 'messages par jour' : 'message par jour'}</span>
              </label>
              <details className="morning-how">
                <summary>Comment ça se passe <ChevronDown size={18} aria-hidden="true" /></summary>
                <ul>
                  <li><strong>À 7&nbsp;h</strong> douzCv lit les annonces. Il garde celles qui vont avec votre CV et qui donnent l’e-mail du recruteur.</li>
                  <li><strong>À 8&nbsp;h&nbsp;10</strong> {form.apply_mode === 'live' ? 'Le premier message part de votre Gmail, avec votre CV.' : 'Le premier message arrive dans votre boîte mail, avec votre CV.'}</li>
                  <li><strong>Ensuite</strong> Un message par heure, jusqu’à 18&nbsp;h&nbsp;10. Jamais deux fois pour la même annonce.</li>
                  <li><strong>Après 2&nbsp;jours sans vous voir</strong> douzCv arrête d’envoyer. Il reprend quand vous revenez.</li>
                </ul>
              </details>
              {form.apply_mode === 'live' && (
                <div className={`morning-consent${pointed === 'consent' ? ' is-sparkling' : ''}`} ref={consentRef}>
                  <TickCard stamp="Bon pour accord" title="Votre accord" checked={consent} onChange={(event) => change({ consent: event.target.checked })} required>
                    J’autorise douzCv à envoyer mon CV et des messages en mon nom, sans me demander à chaque fois. Si le recruteur a une adresse gratuite (Gmail, Yahoo…), il me demande d’abord. Je peux arrêter quand je veux.
                  </TickCard>
                </div>
              )}
            </div>
          )}

          <h4>2. Quel travail cherchez-vous ?</h4>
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
              <span>Quelle ville ? (laissez vide pour tout le pays)</span>
              <input className="input-field" value={form.city} onChange={set('city')} maxLength={60} placeholder="Douala" autoComplete="address-level2" />
            </label>
          </div>
          <TickCard icon={Laptop} title="Ajouter le télétravail" checked={form.remote} onChange={set('remote')}>
            Des emplois à faire depuis chez vous, même pour une entreprise à l’étranger.
          </TickCard>

          <div className="morning-validate">
            {message?.at === 'save' && <Flash message={message} />}
            <button type="submit" className="app-btn app-btn--yellow" disabled={Boolean(busy)}>
              {busy === 'save' ? <Loader2 size={18} className="spin-animate" aria-hidden="true" /> : <Check size={18} strokeWidth={2.8} aria-hidden="true" />} <span>{isStopped ? 'Démarrer' : <>Valider<span className="hide-on-mobile"> les changements</span></>}</span>
            </button>
            {!isStopped && <button type="button" className="app-btn app-btn--ghost" onClick={() => closeSettings()} disabled={Boolean(busy)}>Annuler</button>}
          </div>
        </form>
      )}

      {(settings.apply_mode !== 'off' || sends.length > 0) && <AutoSends sends={sends} onRemove={removeSend} />}

      <div className="morning-card">
        <h3>{shown && !preview ? 'Les matins d’avant' : 'Vos offres de chaque matin'}</h3>
        {history.length ? history.map((report) => (
          <details key={report.id} className="morning-report">
            <summary>
              <span className="morning-row"><strong>{report.title}</strong><time dateTime={report.day}>{dayFormat.format(new Date(report.day))}</time></span>
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <MorningReportCard report={report} sends={reportSends} />
          </details>
        )) : <p className="morning-note">Rien pour l’instant. Chaque matin à 7 h, la liste de vos offres arrive ici.</p>}
      </div>

      {isReplacing && (
        <AppDialog
          title="Un envoi est déjà en cours"
          onClose={() => setIsReplacing(false)}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => { setIsReplacing(false); closeSettings() }}>Garder l’ancien</button>
              <button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={() => { setIsReplacing(false); launch() }}>Arrêter l’ancien et lancer le nouveau</button>
            </>
          )}
        >
          <p className="app-dialog-text">Un seul envoi automatique marche à la fois. Pour lancer le nouveau, il faut arrêter l’ancien.</p>
          <dl className="morning-swap">
            {[['En cours', settings], ['Nouveau', form]].map(([name, choice]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd><strong translate="no">{titleOf(choice.cv_id)}</strong><span translate="no">{[choice.city, choice.country].filter(Boolean).join(', ')}</span><span>{MODE_TEXT[choice.apply_mode]}</span></dd>
              </div>
            ))}
          </dl>
          {queuedCount > 0 && <p className="app-dialog-text">{queuedCount > 1 ? `Les ${queuedCount} messages encore prévus aujourd’hui ne partiront pas.` : 'Le message encore prévu aujourd’hui ne partira pas.'}</p>}
        </AppDialog>
      )}
      {isConnectOpen && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setIsConnectOpen(false)} />}
    </section>
  )
}
