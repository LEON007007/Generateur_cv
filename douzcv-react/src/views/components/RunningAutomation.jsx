import React, { useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { ChevronsRight, FileText, ListChecks, Loader2, Mail, PenLine, Power, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { getGmailStatus } from '../../controllers/gmailController'
import { listMorningReports, saveMorningSettings } from '../../controllers/matinController'
import { useAutoSends } from '../../models/autoSendStore'
import { SEND_STATUS, missedBecause, nextMorning, reportTitle, returnBefore, sendingDay, whyNoSend } from '../../models/morningReport'
import AppDialog from './AppDialog'
import GmailConnectDialog from './GmailConnectDialog'
import useEditSavedCv from './useEditSavedCv'
import '../styles/morning.css'

const MODE_TEXT = { live: 'Il écrit aux recruteurs et joint votre CV', off: 'Il vous envoie les offres, vous postulez', test: 'Un essai : tout arrive chez vous' }
// Heure de Douala, comme dans tous les textes de l'envoi automatique.
const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Douala' })
const dayKey = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Africa/Douala' })
const isToday = (time) => dayKey.format(time) === dayKey.format(Date.now())
const spoken = (time) => clock.format(time).replace(/^0/, '').replace(':', ' h ')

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
  if (mode === 'live') return { label: 'En cours', tone: 'on', title: 'douzCv postule pour vous' }
  if (mode === 'test') return { label: 'Essai en cours', tone: 'trial', title: 'Pour l’instant, c’est un essai', text: 'Les messages arrivent dans votre boîte mail, pas chez les recruteurs.' }
  return { label: 'En cours', tone: 'on', title: 'Vos offres arrivent chaque matin', text: 'À 7 h, dans votre boîte mail et dans la cloche, en haut de l’écran. C’est vous qui postulez.' }
}

/** Le fil de la journée et les réglages de l'automatisation. */
function Details({ settings, gmail, blocked, searching, report, cvTitle, place, day, reviews, onClose, onEdit, onStop, onOpen }) {
  const missed = report && missedBecause(report)
  const applies = settings.apply_mode !== 'off'
  const isNight = nextMorning() === 'ce matin' // avant 7 h, la recherche du jour est encore à venir
  const search = <li><time translate="no">07:00</time><p><strong>Nouvelle recherche d’offres</strong></p><em>{isNight ? 'Ce matin' : 'Demain'}</em></li>
  const facts = [
    ['Ce qu’il fait', MODE_TEXT[settings.apply_mode]],
    ['CV envoyé', cvTitle, true],
    ['Où', place],
    ...(applies ? [
      ['Au maximum', settings.apply_max > 1 ? `${settings.apply_max} messages par jour` : 'Un message par jour'],
      ['Envoyé depuis', gmail.email || 'Gmail pas encore connecté', Boolean(gmail.email)],
      ...(blocked ? [] : [['À ne pas oublier', `Ouvrez douzCv avant ${returnBefore()}, sinon il fait une pause`]])
    ] : [])
  ]

  return (
    <AppDialog
      size="md"
      title="Ce que douzCv fait pour vous"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="app-btn morning-stop" onClick={onStop}><Power size={17} aria-hidden="true" /> Arrêter</button>
          {!['gmail', 'refused'].includes(blocked) && <button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={onEdit}><SlidersHorizontal size={17} aria-hidden="true" /> Modifier</button>}
        </>
      )}
    >
      {reviews > 0 && (
        <button type="button" className="run-review" onClick={onOpen}>
          <strong>{reviews > 1 ? `${reviews} messages attendent votre accord` : 'Un message attend votre accord'}</strong> <span>Lire</span>
        </button>
      )}
      <h3 className="run-heading">Aujourd’hui</h3>
      <ol className="run-line">
        {blocked && <li className="is-failed"><time aria-hidden="true">–</time><p><strong>{PAUSES[blocked].title}</strong> <span>{PAUSES[blocked].text}</span></p><em>En pause</em></li>}
        {isNight && !blocked && search}
        {report && !(blocked && missed) && !searching && (
          <li className={missed ? 'is-failed' : 'is-done'}>
            <time translate="no">{clock.format(Date.parse(report.created_at))}</time>
            <p><strong>{missed ? 'Recherche manquée' : reportTitle(report)}</strong> {missed && <span>{whyNoSend(report)}</span>}</p>
          </li>
        )}
        {searching && !blocked && <li className="is-next"><time aria-hidden="true">–</time><p><strong>Recherche d’offres</strong> <span>Une minute environ.</span></p><em>En cours</em></li>}
        {day.gone.map((send) => (
          <li key={send.id} className={['failed', 'unknown'].includes(send.status) ? 'is-failed' : 'is-done'}>
            <time translate="no" dateTime={send.sent_at}>{clock.format(send.at)}</time>
            <p><strong>{send.offer.title}</strong> <span>{send.offer.company}</span></p><em>{SEND_STATUS[send.status]}</em>
          </li>
        ))}
        {day.planned.map((send, index) => (
          <li key={send.id} className={index ? undefined : 'is-next'}>
            <time translate="no">{clock.format(send.at)}</time>
            <p><strong>{send.offer.title}</strong> <span>{send.offer.company}</span></p><em>{isToday(send.at) ? 'Prévue' : 'Demain'}</em>
          </li>
        ))}
        {applies && !blocked && !searching && !day.gone.length && !day.planned.length && (
          <li><time aria-hidden="true">–</time><p><strong>Aucun message prévu pour l’instant</strong> <span>douzCv écrit seulement si l’offre va avec votre CV et donne l’e-mail du recruteur.</span></p></li>
        )}
        {!isNight && !blocked && search}
      </ol>
      <h3 className="run-heading">Vos réglages</h3>
      <dl className="run-facts">
        {facts.map(([name, value, isOwn]) => <div key={name}><dt>{name}</dt><dd translate={isOwn ? 'no' : undefined}>{value}</dd></div>)}
      </dl>
    </AppDialog>
  )
}

/**
 * L'automatisation qui tourne : ce qu'elle fait, avec quel CV, où elle en est aujourd'hui, « Détails » et « Arrêter ».
 * `cv` : le CV envoyé (undefined : en cours de lecture ; null : il n'existe plus). `blocked` : ce qui la met en pause (voir blockedBy).
 * `onChangeCv`, `actions` et `children` : ce que l'onglet « Envoi automatique » y ajoute.
 */
export default function RunningAutomation({ settings, cv, blocked: missing, onChange, onStopped, onEdit, onOpen, onChangeCv, actions, children }) {
  const { user } = useUser()
  const gmail = getGmailStatus(user)
  const { sends, reviews, searching, load } = useAutoSends()
  const [report, setReport] = useState(null) // celui d'aujourd'hui
  const cvTitle = cv === undefined ? '…' : cv?.title || 'Aucun CV choisi'
  const [open, setOpen] = useState('') // '' | 'details' | 'stop' | 'gmail'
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
  const why = next || day.gone.length || reviews.length ? '' : whyNoSend(report)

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

  return (
    <section className="morning-card run" aria-labelledby="run-title">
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

      <div className="autopilot-actions run-actions">
        <button type="button" className={`app-btn ${blocked ? 'app-btn--ghost' : 'app-btn--yellow'}`} onClick={() => setOpen('details')}><ListChecks size={18} aria-hidden="true" /> Détails</button>
        <button type="button" className="app-btn morning-stop" onClick={() => setOpen('stop')}><Power size={17} aria-hidden="true" /> Arrêter</button>
        {actions}
      </div>

      <div className="morning-cv">
        <span className="morning-arrow" aria-hidden="true"><ChevronsRight size={20} strokeWidth={2.6} /></span>
        <p><span>Avec ce CV</span> <strong translate="no">{cvTitle}</strong> <em>{place}</em></p>
        {onChangeCv && <button type="button" className="app-btn morning-cv-change" onClick={onChangeCv}><FileText size={16} aria-hidden="true" /> Changer de CV</button>}
      </div>
      {children}

      {open === 'details' && (
        <Details
          settings={settings} gmail={gmail} blocked={blocked} searching={searching} report={report} cvTitle={cvTitle} place={place} day={day} reviews={reviews.length}
          onClose={() => setOpen('')} onStop={() => setOpen('stop')}
          onEdit={() => { setOpen(''); onEdit() }} onOpen={() => { setOpen(''); onOpen?.() }}
        />
      )}
      {open === 'gmail' && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setOpen('')} />}
      {editDialog}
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
