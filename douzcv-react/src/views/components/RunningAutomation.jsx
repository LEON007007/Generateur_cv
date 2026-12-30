import React, { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { Building2, ChevronsRight, FileText, ListChecks, Loader2, Mail, PenLine, Power, TriangleAlert } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { listMorningReports, saveMorningSettings } from '../../controllers/matinController'
import { appliedOffers } from '../../models/appliedOffers'
import { useAutoSends } from '../../models/autoSendStore'
import { useCVStore } from '../../models/cvStore'
import { SEND_STATUS, missedBecause, nextMorning, offerAction, reportTitle, sendingDay, whyNoSend } from '../../models/morningReport'
import AppDialog from './AppDialog'
import GmailConnectDialog from './GmailConnectDialog'
import useEditSavedCv from './useEditSavedCv'
import '../styles/morning.css'

// Heure de Douala, comme dans tous les textes de l'envoi automatique.
const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Douala' })
const dayKey = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Africa/Douala' })
const isToday = (time) => dayKey.format(time) === dayKey.format(Date.now())
const spoken = (time) => clock.format(time).replace(/^0/, '').replace(':', ' h ').replace(/ 00$/, '')

// Ce qui la bloque (voir blockedBy) : rien n'est cherché ni envoyé tant que la personne ne l'a pas réglé.
const PAUSES = {
  gmail: { title: 'Connectez votre Gmail', text: 'Sans lui, douzCv ne cherche rien et n’envoie rien : vos offres y arrivent et vos messages en partent. Connectez-le, et tout repart.' },
  noCv: { title: 'Choisissez un CV', text: 'Celui que vous aviez choisi n’existe plus. Choisissez-en un autre, et tout repart.' },
  cv: { title: 'Votre CV n’est pas terminé', text: 'Remplissez-le à 100 %, ou choisissez-en un autre. Tout repart ensuite.' },
  refused: { title: 'Gmail refuse d’envoyer', text: 'Connectez-le de nouveau, et cochez bien « Envoyer des e-mails en votre nom ». Tout repart ensuite.' }
}

/** Ce que l'automatisation fait, ou ce qui la bloque. */
const stateOf = ({ apply_mode: mode }, blocked) => {
  if (blocked) return { label: 'En pause', tone: 'warning', ...PAUSES[blocked] }
  if (mode === 'live') return { label: 'En cours', tone: 'on', title: 'douzCv postule pour vous', text: 'Dès 8 h, il écrit à un recruteur par heure et joint votre CV. Une notification vous le dit à chaque envoi.' }
  if (mode === 'test') return { label: 'Essai en cours', tone: 'trial', title: 'Pour l’instant, c’est un essai', text: 'Dès 8 h, un message par heure arrive dans votre boîte mail, pas chez les recruteurs.' }
  return { label: 'En cours', tone: 'on', title: 'Vos offres arrivent chaque matin', text: 'À 7 h, dans votre boîte mail et dans la cloche, en haut de l’écran. C’est vous qui postulez.' }
}

/** La journée, heure par heure : ce qui est fait en vert, le prochain message en jaune, les places vides (`free`), puis ce qui reste à la personne (`todo` offres). */
/** L'eau : une vague descend la ligne (`flows` : le chemin parcouru), et des ondes s'ouvrent autour de la boule qu'elle atteint. */
const Water = ({ flows = true }) => (
  <>
    {flows && <span className="run-water" aria-hidden="true"><i /><i /></span>}
    <span className="run-ripples" aria-hidden="true"><i /><i /><i /></span>
  </>
)

function DayLine({ settings, blocked, searching, report, day, todo, free, onFill, onShowOffers }) {
  const missed = report && missedBecause(report)
  const isNight = nextMorning() === 'ce matin' // avant 7 h, la recherche du jour est encore à venir
  const search = <li><time translate="no">7 h</time><p><strong>Nouvelle recherche d’offres</strong></p><em>{isNight ? 'Ce matin' : 'Demain'}</em></li>
  const applies = settings.apply_mode !== 'off'
  const isEmpty = applies && !blocked && !searching && !missed && report && !day.gone.length && !day.planned.length
  return (
    <ol className="run-line">
      {isNight && !blocked && search}
      {report && !(blocked && missed) && !searching && (
        <li className={missed ? 'is-failed' : 'is-done'}>
          <Water />
          <time translate="no">{spoken(Date.parse(report.created_at))}</time>
          <p><strong>{missed ? 'Recherche manquée' : 'Recherche faite'}</strong> <span>{missed ? whyNoSend(report) : reportTitle(report)}</span></p>
        </li>
      )}
      {searching && !blocked && <li className="is-next"><Water flows={false} /><time aria-hidden="true">–</time><p><strong>Recherche d’offres</strong> <span>Une minute environ.</span></p><em>En cours</em></li>}
      {day.gone.map((send, index) => (
        <li key={send.id} className={['failed', 'unknown'].includes(send.status) ? 'is-failed' : 'is-done'} style={{ '--rang': index + 1 }}>
          <Water />
          <time translate="no" dateTime={send.sent_at}>{spoken(send.at)}</time>
          <p><strong>{send.offer.title}</strong> <span>{send.offer.company}</span></p><em>{SEND_STATUS[send.status]}</em>
        </li>
      ))}
      {day.planned.map((send, index) => (
        <li key={send.id} className={index ? undefined : 'is-next'} style={{ '--rang': day.gone.length + 1 }}>
          {!index && <Water flows={false} />}
          <time translate="no">{spoken(send.at)}</time>
          <p><strong>{send.offer.title}</strong> <span>{send.offer.company}</span></p><em>{!isToday(send.at) ? 'Demain' : index ? 'Prévue' : 'La prochaine'}</em>
        </li>
      ))}
      {isEmpty && free <= 0 && <li><time aria-hidden="true">–</time><p><strong>Pas de message automatique aujourd’hui</strong> {!todo && <span>{whyNoSend(report)}</span>}</p></li>}
      {free > 0 && (
        <li>
          <time aria-hidden="true">–</time>
          <p><strong>{isEmpty ? 'Pas de message automatique aujourd’hui' : free > 1 ? `Encore ${free} messages possibles` : 'Encore un message possible'}</strong> <span>douzCv peut aussi écrire aux entreprises qui recrutent pour un autre poste.</span></p>
          <button type="button" className="app-btn app-btn--ghost" onClick={onFill}>Remplir ma journée</button>
        </li>
      )}
      {todo > 0 && !searching && (
        <li className="is-yours">
          <span className="run-who">Vous</span>
          <p><strong>{todo > 1 ? `${todo} offres vous attendent` : 'Une offre vous attend'}</strong> <span>{applies ? 'Le recruteur ne donne pas son e-mail. douzCv prépare tout, vous postulez en une minute.' : 'douzCv prépare tout, vous postulez en une minute.'}</span></p>
          <button type="button" className="app-btn app-btn--yellow" onClick={onShowOffers}>Postuler</button>
        </li>
      )}
      {!isNight && !blocked && search}
    </ol>
  )
}

/**
 * L'automatisation qui tourne : ce qu'elle fait, avec quel CV, où elle en est aujourd'hui, et « Arrêter ».
 * `cv` : le CV envoyé (undefined : en cours de lecture ; null : il n'existe plus). `blocked` : ce qui la met en pause (voir blockedBy).
 * `isFull`, `onChangeCv`, `onShowOffers`, `onFilled` et `children` : l'onglet « Envoi automatique », avec la journée heure par heure. Ailleurs, « Détails » y mène (`onOpen`).
 */
export default function RunningAutomation({ settings, cv, blocked: missing, onChange, onStopped, onEdit, onOpen, isFull = false, onShowOffers, onFilled, onChangeCv, actions, children }) {
  const { user } = useUser()
  const gmail = getGmailStatus(user)
  const { sends, reviews, searching, load, catchUp } = useAutoSends()
  const [report, setReport] = useState(null) // celui d'aujourd'hui
  const cvTitle = cv === undefined ? '…' : cv?.title || 'Aucun CV choisi'
  const applications = useCVStore((state) => state.applications)
  const [open, setOpen] = useState('') // '' | 'stop' | 'gmail' | 'fill'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { apply_mode: mode, apply_max: max } = settings

  useEffect(() => { load().catch(() => {}) }, [load])
  useEffect(() => {
    if (!searching) listMorningReports(1).then(([last]) => setReport(last && isToday(Date.parse(last.created_at)) ? last : null), () => {})
  }, [searching])

  const blocked = missing === 'cv' && !cv ? 'noCv' : missing
  const state = stateOf(settings, blocked)
  const place = [[settings.city, settings.country].filter(Boolean).join(', '), settings.remote ? 'télétravail' : ''].filter(Boolean).join(' et ')
  const day = { ...sendingDay(sends, settings), ...(blocked && { planned: [] }) } // en pause : rien n'est prévu
  const sent = day.gone.filter((send) => send.status === 'sent').length
  const today = day.planned.filter((send) => isToday(send.at)).length
  const [next] = day.planned
  // Places vides que les candidatures spontanées rempliraient, tant que la personne ne les a pas activées.
  const free = mode !== 'off' && !settings.apply_open && !blocked && !searching && report ? max - sent - today : 0
  const why = isFull || next || day.gone.length || reviews.length ? '' : whyNoSend(report)
  const applied = appliedOffers({ applications })
  const byUrl = new Map(sends.map((send) => [send.url, send]))
  // 'review' : ces offres ont leur carte « à valider » ; ignorées, on n'y revient pas.
  const todo = (report?.offers || []).filter((offer) => offer.plan !== 'review' && offerAction(offer, byUrl.get(offer.url), applied.has(offer.url)).canPrepare).length

  const { edit: completeCv, dialog: editDialog } = useEditSavedCv(async (id, action) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  })

  const stop = async () => {
    setBusy(true)
    setError('')
    try {
      const saved = await saveMorningSettings(user.id, { enabled: false })
      await load()
      onStopped()
      onChange(saved)
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }

  const fill = async () => {
    setBusy(true)
    setError('')
    try {
      onChange(await saveMorningSettings(user.id, { apply_open: true }))
      catchUp(true).catch((failure) => console.warn('[matin]', failure.message))
      setOpen('')
      onFilled()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const controls = (
    <div className="autopilot-actions run-actions">
      {!isFull && <button type="button" className={`app-btn ${blocked ? 'app-btn--ghost' : 'app-btn--yellow'}`} onClick={onOpen}><ListChecks size={18} aria-hidden="true" /> Détails</button>}
      <button type="button" className="app-btn morning-stop" onClick={() => setOpen('stop')}><Power size={17} aria-hidden="true" /> Arrêter</button>
      {actions}
    </div>
  )

  // Dans l'onglet « Envoi automatique », chaque partie est un bloc à elle, comme les cartes du Suivi.
  return (
    <section className={isFull ? 'run run-blocks' : 'morning-card run'} aria-labelledby="run-title">
      <div className="run-head">
        <p className={`morning-status-label is-${state.tone}`}>{state.label}</p>
        <h2 id="run-title">{state.title}</h2>
        {state.text && <p>{state.text}</p>}
        {searching && !blocked && <p className="run-search" role="status"><Loader2 size={17} className="spin-animate" aria-hidden="true" /> <span>douzCv cherche vos offres en ce moment. Une minute environ.</span></p>}
        {blocked === 'noCv' ? (
          <button type="button" className="app-btn app-btn--yellow run-fix" onClick={onEdit}><FileText size={17} aria-hidden="true" /> Choisir un CV</button>
        ) : blocked === 'cv' ? (
          <button type="button" className="app-btn app-btn--yellow run-fix" onClick={() => completeCv(cv)} disabled={busy}>{busy ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <PenLine size={17} aria-hidden="true" />} Compléter ce CV</button>
        ) : blocked && (
          <button type="button" className="app-btn app-btn--yellow run-fix" onClick={() => setOpen('gmail')}><Mail size={17} aria-hidden="true" /> Connecter Gmail</button>
        )}
        {error && !open && <p className="morning-flash is-error" role="alert"><TriangleAlert size={18} aria-hidden="true" /> <span>{error}</span></p>}
        {isFull && controls}
      </div>

      {mode !== 'off' && !blocked && (
        <div className="run-day">
          <p className="run-count"><strong>{sent > 1 ? `${sent} messages envoyés aujourd’hui` : sent ? 'Un message envoyé aujourd’hui' : 'Aucun message envoyé aujourd’hui'}</strong> <span>{`${max} au maximum`}</span></p>
          <div className="run-bar" aria-hidden="true">
            {Array.from({ length: max }, (_, index) => <span key={index} className={index < sent ? 'is-sent' : index < sent + today ? 'is-planned' : undefined} />)}
          </div>
          {!searching && why && <p className="run-why">{why}</p>}
          {!searching && <p className="run-next">{!next ? `Prochaine recherche ${nextMorning()}, à 7 h` : isToday(next.at) ? `Prochain message vers ${spoken(next.at)}` : `Prochain message demain, vers ${spoken(next.at)}`}</p>}
        </div>
      )}

      {!isFull && reviews.length > 0 && (
        <button type="button" className="run-review" onClick={onOpen}>
          <strong>{reviews.length > 1 ? `${reviews.length} messages attendent votre accord` : 'Un message attend votre accord'}</strong> <span>Lire</span>
        </button>
      )}
      {isFull && (
        <div className="run-today">
          <h3>Votre journée</h3>
          <DayLine settings={settings} blocked={blocked} searching={searching} report={report} day={day} todo={todo} free={free} onFill={() => setOpen('fill')} onShowOffers={onShowOffers} />
        </div>
      )}

      {!isFull && controls}

      <div className="morning-cv">
        <span className="morning-arrow" aria-hidden="true"><ChevronsRight size={20} strokeWidth={2.6} /></span>
        <p><span>Avec ce CV</span> <strong translate="no">{cvTitle}</strong> <em>{place}</em>{isFull && mode !== 'off' && gmail.email && <> <em>Envoyé depuis <span className="run-mail" translate="no">{gmail.email}</span></em></>}</p>
        {onChangeCv && <button type="button" className="app-btn morning-cv-change relief relief--green" onClick={onChangeCv}><FileText size={16} aria-hidden="true" /> Changer de CV</button>}
      </div>
      {children}

      {open === 'gmail' && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setOpen('')} />}
      {editDialog}
      {open === 'fill' && (
        <AppDialog
          title="Remplir ma journée ?"
          onClose={() => setOpen('')}
          busy={busy}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setOpen('')} disabled={busy}>Pas maintenant</button>
              <button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={fill} disabled={busy}>{busy ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <Building2 size={17} aria-hidden="true" />} Oui, remplir</button>
            </>
          )}
        >
          <p className="app-dialog-text">Quand il reste de la place, douzCv écrit aussi aux entreprises de votre zone qui recrutent pour un autre poste. Il leur propose votre profil et joint votre CV : c’est une candidature spontanée.</p>
          <p className="app-dialog-text">Les offres qui vont avec votre CV passent toujours en premier. Une entreprise ne reçoit qu’un seul message de ce genre.</p>
          {error && <p className="morning-flash is-error" role="alert"><TriangleAlert size={18} aria-hidden="true" /> <span>{error}</span></p>}
        </AppDialog>
      )}
      {open === 'stop' && (
        <AppDialog
          title="Tout arrêter ?"
          onClose={() => setOpen('')}
          busy={busy}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setOpen('')} disabled={busy}>Laisser tourner</button>
              <button type="button" className="app-btn app-btn--danger" onClick={stop} disabled={busy}>{busy ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <Power size={17} aria-hidden="true" />} Arrêter</button>
            </>
          )}
        >
          <p className="app-dialog-text">{mode === 'off'
            ? 'Vous ne recevrez plus vos offres le matin.'
            : day.planned.length ? 'Plus aucun message ne partira, même ceux déjà prévus.' : 'Plus aucun message ne partira.'}</p>
          <p className="app-dialog-text">Vous pourrez relancer quand vous voulez.</p>
          {error && <p className="morning-flash is-error" role="alert"><TriangleAlert size={18} aria-hidden="true" /> <span>{error}</span></p>}
        </AppDialog>
      )}
    </section>
  )
}
