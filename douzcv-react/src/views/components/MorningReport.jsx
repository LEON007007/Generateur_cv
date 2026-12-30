import React, { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useUser } from '@clerk/react'
import { ArrowRight, BellRing, BriefcaseBusiness, Building2, CalendarDays, Check, CheckCircle2, ChevronDown, Clock, FlaskConical, Laptop, Loader2, Mail, RefreshCw, Search, Send, ShieldCheck, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { getGmailStatus, needsGmail } from '../../controllers/gmailController'
import { uploadAutoCv } from '../../controllers/autoCvController'
import { checkGmail, listMorningReports, previewMorningReport, removeQueuedSend, saveMorningSettings, sendTrialEmail } from '../../controllers/matinController'
import { getCvCompleteness, requireCompleteCv } from '../../controllers/cvCompletenessController'
import { listSavedCvs } from '../../controllers/savedCvController'
import { useAutoSends } from '../../models/autoSendStore'
import { isSearchTime, missedBecause, nextMorning, replacesRunning, reportTitle, returnBefore } from '../../models/morningReport'
import AiLogo from './AiLogo'
import AppDialog from './AppDialog'
import AutoSends from './AutoSends'
import GmailConnectDialog from './GmailConnectDialog'
import MorningReportCard, { Score } from './MorningReportCard'
import ReviewList from './ReviewList'
import RunningAutomation from './RunningAutomation'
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
  { icon: Search, title: 'À 7 h, il cherche', text: 'douzCv lit plus de 50 sites et garde les offres qui vont avec votre CV.' },
  { icon: Send, title: 'Dès 8 h, il postule', text: 'Un message par heure part chez un recruteur, avec votre CV.' },
  { icon: BellRing, title: 'À chaque envoi, vous le savez', text: 'Une notification vous dit à quelle entreprise il a écrit.' }
]
const FILLING = 'C’est activé ! douzCv cherche des entreprises pour remplir votre journée.'
const MODE_TEXT = { live: 'douzCv postule pour vous', off: 'vous recevez les offres', test: 'essai, rien ne part aux recruteurs' }
const hourFormat = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Douala' })
const hourOf = (time) => hourFormat.format(Date.parse(time)).replace(/^0/, '').replace(':', ' h ').replace(/ 00$/, '')
const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
/** Résultat d'une action, là où la personne regarde : vert ou rouge, jamais une petite ligne. */
function Flash({ message, flashRef }) {
  if (!message) return null
  const Icon = message.error ? TriangleAlert : CheckCircle2
  return <p ref={flashRef} className={`morning-flash${message.error ? ' is-error' : ''}${message.done ? ' is-sparkling' : ''}`} role={message.error ? 'alert' : 'status'}><Icon size={18} aria-hidden="true" /> <span>{message.text}</span></p>
}

const foldArrow = <span className="fold-arrow relief" aria-hidden="true"><b>Ouvrir</b><b>Fermer</b> <ChevronDown size={18} /></span>

/**
 * Onglet « Envoi automatique ». Ordre : ce qui se passe, ce qui bloque, ce qui attend un accord, les offres trouvées, puis les réglages.
 * `automationCv` et `blockedByAccount` : le CV envoyé et ce qui met l'envoi en pause (voir RunningAutomation).
 */
export default function MorningReport({ settings, automationCv, blockedByAccount, defaultCvId, startOnForm, onChange }) {
  const { user } = useUser()
  const gmail = getGmailStatus(user)
  const [cvs, setCvs] = useState([])
  const [reports, setReports] = useState([])
  const { sends: allSends, reviews, preview, draft, load: loadSends, catchUp } = useAutoSends()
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
  // Gmail d'abord : tant qu'il ne peut pas envoyer, il n'y a pas de formulaire et rien ne démarre. `refusal` : ce que le serveur vient d'en dire.
  const [refusal, setRefusal] = useState('')
  const isGmailReady = gmail.connected && !refusal
  const blocked = gmail.connected && refusal ? 'refused' : blockedByAccount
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
    // « Modifier » touché depuis les offres : on arrive sur le formulaire, une fois ce qui est au-dessus affiché.
    listMorningReports().then(setReports, failed).then(() => { if (startOnForm) openSettings() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSends])

  // Recherche rattrapée dans la journée : ses offres s'affichent dès qu'elle est finie.
  useEffect(() => useAutoSends.subscribe((state, before) => {
    if (before.searching && !state.searching) listMorningReports().then(setReports, () => {})
  }), [])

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
      if (needsGmail(error)) { setRefusal(error.message); show(topRef) }
      else setMessage({ at: name, error: true, text: error.message })
    } finally {
      setBusy('')
    }
  }

  const chosenCv = cvs.find((cv) => cv.id === form.cv_id)
  const save = async (enabled) => {
    const applies = form.apply_mode !== 'off'
    if (!chosenCv) throw new Error('Choisissez d’abord un CV.')
    requireCompleteCv(chosenCv.cv)
    if (form.apply_mode === 'live' && !consent) throw new Error('Il manque votre accord : cochez la case juste au-dessus.')
    // Le serveur demande à Google : l'écran peut croire ce Gmail connecté alors que l'accès a été retiré.
    if (enabled) await checkGmail()
    onChange(await saveMorningSettings(user.id, {
      enabled, cv_id: form.cv_id || null, country: form.country, city: form.city.trim(), remote: form.remote,
      apply_mode: form.apply_mode, apply_max: Number(form.apply_max), apply_open: form.apply_open,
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
    const isNew = replacesRunning({ ...settings, enabled: true }, form) // même si l'ancien envoi était arrêté
    const isMore = form.apply_mode !== 'off' && form.apply_open && !settings.apply_open // les places vides d'aujourd'hui se remplissent tout de suite
    await save(true)
    if (isNew) {
      // Les messages prévus répondaient à l'ancien choix : ils ne partent plus.
      await Promise.all(useAutoSends.getState().sends.filter((send) => send.status === 'queued').map((send) => removeQueuedSend(send.id)))
      await loadSends()
    }
    catchUp(isNew || isMore).catch((error) => console.warn('[matin]', error.message))
    if (!isNew && isMore && isSearchTime()) finish(FILLING)
    else if (isNew && isSearchTime()) finish(isOther ? 'C’est fait : l’ancien envoi est arrêté. douzCv cherche vos nouvelles offres maintenant.' : 'C’est parti ! douzCv cherche vos offres maintenant.')
    else finish(isOther ? `C’est fait : l’ancien envoi est arrêté. Le nouveau commence ${nextMorning()}, à 7 h.`
      : wasEnabled ? `C’est enregistré. Vos changements comptent dès ${nextMorning()}, à 7 h.`
      : `C’est parti ! Vos premières offres arrivent ${nextMorning()}, à 7 h.`)
  })
  const submit = (event) => {
    event.preventDefault()
    if (!blocked && replacesRunning(settings, form) && (form.apply_mode !== 'live' || consent)) setIsReplacing(true)
    else launch()
  }
  const removeSend = (id) => run('remove', async () => { await removeQueuedSend(id); await loadSends() })
  const sendTrial = () => run('trial', async () => {
    if (replacesRunning(settings, form)) throw new Error('Un envoi est déjà en cours. Validez d’abord vos changements, puis demandez l’exemple.')
    await save(settings.enabled)
    const { title, sample } = await sendTrialEmail()
    await loadSends()
    setMessage({ at: 'trial', text: `Ouvrez votre boîte ${gmail.email} : voilà ce que lira un recruteur. ${sample ? 'Aucune offre avec l’e-mail du recruteur ne vous allait, alors nous avons répondu à une annonce inventée.' : `Le message répond à l’offre « ${title} ».`} Il vous plaît ? Choisissez « Postuler à ma place ».` })
  })
  const isStopped = !settings.enabled
  const isFormOpen = isGmailReady && (isStopped || isEditing)
  const showOffers = () => run('preview', async () => {
    // Les réglages à l'écran comptent, mais regarder ses offres ne doit jamais activer l'envoi réel ni remplacer celui qui tourne : cela passe par la validation.
    if (draft || isStopped) {
      if (replacesRunning(settings, form) || (form.apply_mode === 'live' && settings.apply_mode !== 'live')) throw new Error(isGmailReady ? 'Validez d’abord vos réglages, plus bas. Ensuite, regardez vos offres.' : 'Connectez d’abord votre Gmail.')
      await save(settings.enabled)
    }
    useAutoSends.setState({ preview: { ...await previewMorningReport(), at: Date.now() } })
    show(offersRef)
  })

  const isApplying = settings.enabled && settings.apply_mode !== 'off'
  const isTrial = isApplying && settings.apply_mode === 'test' && !blocked
  const titleOf = (id) => cvs.find((cv) => cv.id === id)?.title || '…'
  const cvTitle = titleOf(settings.cv_id)
  // Deux CV peuvent porter le même titre : la date les départage.
  const cvName = (cv) => (cvs.some((other) => other !== cv && other.title === cv.title) ? `${cv.title} (${shortDay.format(new Date(cv.updatedAt))})` : cv.title)
  const queuedCount = sends.filter((send) => send.status === 'queued').length
  // Les offres demandées à l'instant passent devant celles de 7 h.
  const todayReport = reports[0]?.day === new Date().toISOString().slice(0, 10) ? reports[0] : null
  // Une recherche manquée est déjà expliquée dans la carte du haut.
  const shown = preview || (todayReport && !missedBecause(todayReport) ? todayReport : null)
  const history = reports.filter((report) => report !== shown)

  // Notification touchée (?voir=envoi-… ou rapport-…) : la ligne s'ouvre et vient à l'écran, une fois.
  const { search, key: visit } = useLocation()
  const asked = new URLSearchParams(search).get('voir')
  const shownVisit = useRef('')
  useEffect(() => {
    const row = asked && shownVisit.current !== visit && document.getElementById(asked)
    if (!row) return
    shownVisit.current = visit
    for (let box = row.closest('details'); box; box = box.parentElement.closest('details')) box.open = true
    row.scrollIntoView({ block: 'center' })
  }, [asked, visit, sends.length, reports.length])
  const refresh = (
    <button type="button" className="app-btn relief" onClick={showOffers} disabled={Boolean(busy) || !chosenCv}>
      {busy === 'preview' ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
      {busy === 'preview' ? 'Recherche (40 s)…' : shown ? 'Actualiser' : 'Voir mes offres'}
    </button>
  )
  return (
    <section className="morning" aria-label="Envoi automatique" ref={topRef}>
      {isStopped ? (
        <div className="morning-card morning-status">
          <p className="morning-status-label">Éteint</p>
          <h2 id="morning-title">Vivez votre journée. douzCv postule pour vous.</h2>
          <ol className="morning-steps">{STEPS.map(({ icon: Icon, title, text }) => <li key={title}><Icon size={20} aria-hidden="true" /> <span className="morning-step"><strong>{title}</strong> <span>{text}</span></span></li>)}</ol>
          <div className="morning-status-actions">
            {isGmailReady && <button type="button" className="app-btn app-btn--yellow" onClick={openSettings}>Commencer <ArrowRight size={18} aria-hidden="true" /></button>}
            {!shown && refresh}
          </div>
        </div>
      ) : (
        <RunningAutomation
          settings={settings} cv={automationCv} blocked={blocked} onChange={onChange} onStopped={() => finish('C’est arrêté. douzCv n’envoie plus rien.')} onEdit={openSettings} onChangeCv={isGmailReady ? changeCv : undefined}
          isFull onShowOffers={() => { offersRef.current.open = true; show(offersRef) }}
          onFilled={() => { setMessage({ done: true, text: isSearchTime() ? FILLING : `C’est activé ! Ça commence ${nextMorning()}, à 7 h.` }); show(flashRef, 'center') }}
          actions={<>{isGmailReady && <button type="button" className="app-btn app-btn--ghost" onClick={openSettings}><SlidersHorizontal size={17} aria-hidden="true" /> Modifier</button>}{!shown && refresh}</>}
        >
          {isTrial && (
            <div className="morning-notice is-green">
              <ShieldCheck size={20} aria-hidden="true" />
              <p><strong>Les recruteurs ne reçoivent rien</strong> pendant l’essai. Les messages vous plaisent ?</p>
              <button type="button" className="app-btn app-btn--primary" onClick={goLive}><Send size={16} aria-hidden="true" /> Écrire aux recruteurs</button>
            </div>
          )}
          {isApplying && !blocked && (
            <div className="morning-notice">
              <Clock size={20} aria-hidden="true" />
              <p>Ouvrez douzCv avant <strong>{deadline}</strong>. Après 2 jours sans vous voir, il arrête d’envoyer.</p>
            </div>
          )}
        </RunningAutomation>
      )}
      {message && !['save', 'trial'].includes(message.at) && <Flash message={message} flashRef={flashRef} />}

      {isStopped && !isGmailReady && (
        <div className="morning-card morning-ready">
          <h3>Avant de démarrer</h3>
          <ol className="morning-steps">
            {cvs.some((cv) => getCvCompleteness(cv.cv).complete) && <li className="is-done"><Check size={20} strokeWidth={2.8} aria-hidden="true" /> <span>Votre CV est rempli à 100 %.</span></li>}
            <li><Mail size={20} aria-hidden="true" /> <span role={refusal ? 'alert' : undefined}><strong>Connectez votre Gmail.</strong> <span>{refusal || 'Vos offres y arrivent, et vos messages en partent. Sans lui, l’envoi automatique ne peut pas démarrer.'}</span></span></li>
          </ol>
          <button type="button" className="app-btn app-btn--yellow" onClick={() => setIsConnectOpen(true)}><Mail size={17} aria-hidden="true" /> Connecter Gmail</button>
        </div>
      )}

      <ReviewList />

      {shown && (
        <details className="morning-card morning-offers" ref={offersRef} open>
          <summary id={`rapport-${shown.id}`}>
            <span className="icon-chip icon-chip--yellow" aria-hidden="true"><BriefcaseBusiness size={21} /></span>
            <h3>{reportTitle(shown)}</h3>
            <span className="morning-kicker">{preview ? 'Trouvées à l’instant. Rien n’a été envoyé.' : shown.offers.length ? `Trouvées aujourd’hui à ${hourOf(shown.created_at)}` : `Aujourd’hui à ${hourOf(shown.created_at)}`}</span>
            {foldArrow}
          </summary>
          <div className="morning-offers-head">
            {shown.offers.length > 0 && <p className="offer-legend"><Score value={95} /> <span>Le chiffre dit si l’offre va bien avec votre CV. 100, c’est parfait.</span></p>}
            {refresh}
          </div>
          <MorningReportCard report={shown} sends={reportSends} cv={automationCv} />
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
        </details>
      )}

      {isFormOpen && (
        <form className={`morning-card morning-form${pointed === 'form' ? ' is-pointed' : ''}`} ref={formRef} onSubmit={submit} onAnimationEnd={({ animationName }) => { if (['section-flash', 'field-glow'].includes(animationName)) setPointed('') }}>
          <h3>{isStopped ? 'Deux questions, et c’est prêt' : 'Modifier'}</h3>
          {!isStopped && !blocked && (
            <div className="morning-notice is-green morning-running">
              <Send size={20} aria-hidden="true" />
              <p><strong>Un envoi automatique est déjà en cours</strong>, avec le CV « <span translate="no">{cvTitle}</span> ». Il continue tant que vous n’avez pas validé.</p>
            </div>
          )}
          <fieldset className="morning-apply">
            <legend>1. Que doit faire douzCv ?</legend>
            {APPLY_MODES.map(({ value, icon: Icon, label, help }) => {
              return (
                <label key={value} className={`morning-mode${form.apply_mode === value ? ' is-active' : ''}`}>
                  <input type="radio" name="apply_mode" value={value} checked={form.apply_mode === value} onChange={set('apply_mode')} />
                  <Icon size={20} aria-hidden="true" />
                  <span className="morning-mode-text">
                    <strong>{label}</strong>
                    <span>{help}</span>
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
                  <button type="button" className="app-btn app-btn--ghost" onClick={sendTrial} disabled={Boolean(busy) || !chosenCv}>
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
              <TickCard icon={Building2} title="Remplir ma journée" checked={form.apply_open} onChange={set('apply_open')}>
                S’il reste de la place, douzCv propose aussi votre profil aux entreprises qui recrutent pour un autre poste. C’est une candidature spontanée.
              </TickCard>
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
                  {cvs.map((cv) => { const { complete, percent } = getCvCompleteness(cv.cv); return <option key={cv.id} value={cv.id} disabled={!complete}>{complete ? cvName(cv) : `${cvName(cv)} (à terminer, ${percent} %)`}</option> })}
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

      {sends.length + history.length > 0 && (
        <div className="morning-card morning-past">
          {sends.length > 0 && (
            <details>
              <summary><span className="icon-chip icon-chip--blue" aria-hidden="true"><Mail size={21} /></span> <h3>Lire les messages</h3> <span className="fold-count">{sends.length}</span> {foldArrow}</summary>
              <AutoSends sends={sends} onRemove={removeSend} />
            </details>
          )}
          {history.length > 0 && (
            <details>
              <summary><span className="icon-chip icon-chip--green" aria-hidden="true"><CalendarDays size={21} /></span> <h3>Les offres des autres jours</h3> <span className="fold-count">{history.length}</span> {foldArrow}</summary>
              {history.map((report) => (
                <details key={report.id} id={`rapport-${report.id}`} className="morning-report">
                  <summary>
                    <span className="morning-row"><strong>{report.title}</strong><time dateTime={report.day}>{dayFormat.format(new Date(report.day))}</time></span>
                    <ChevronDown size={18} aria-hidden="true" />
                  </summary>
                  <MorningReportCard report={report} sends={reportSends} cv={automationCv} />
                </details>
              ))}
            </details>
          )}
        </div>
      )}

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
